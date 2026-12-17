-- Chatter: disappearing-message schema and lifecycle.
--
-- Reconstructed from the live PostgreSQL catalog on 2026-12-17.
-- Requires the base schema (conversations, conversation_members, messages,
-- auth.users, and public.is_conversation_member(uuid)) to exist first.
--
-- This migration intentionally does NOT create pg_cron jobs or Edge Function
-- secrets. The live cron schedule is managed separately; its media-cleanup
-- command was found to contain a credential and must be rotated out of band.
--
-- Apply only to a disposable database / isolated restore first. Do not apply
-- to production until the documented backup + restore gate has passed.

begin;

-- The live system-message RPC writes this flag; the checked-in base schema
-- currently omits it, so add it here for a reproducible clean install.
alter table public.messages
  add column if not exists is_system boolean not null default false;

create table if not exists public.conversation_disappearing_settings (
  conversation_id uuid primary key
    references public.conversations(id) on delete cascade,
  mode text not null default '12h'
    check (mode = any (array['off'::text, 'immediate'::text, '12h'::text])),
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

create table if not exists public.message_view_recipients (
  message_id uuid not null
    references public.messages(id) on delete cascade,
  user_id uuid not null
    references auth.users(id) on delete cascade,
  primary key (message_id, user_id)
);

create index if not exists message_view_recipients_user_idx
  on public.message_view_recipients(user_id, message_id);

create table if not exists public.message_views (
  message_id uuid not null
    references public.messages(id) on delete cascade,
  user_id uuid not null
    references auth.users(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  expires_at timestamptz,
  primary key (message_id, user_id)
);

create index if not exists message_views_expiry_idx
  on public.message_views(expires_at);

alter table public.conversation_disappearing_settings enable row level security;
alter table public.message_view_recipients enable row level security;
alter table public.message_views enable row level security;

drop policy if exists "members read disappearing settings"
  on public.conversation_disappearing_settings;
create policy "members read disappearing settings"
  on public.conversation_disappearing_settings
  for select to authenticated
  using (public.is_conversation_member(conversation_id));

drop policy if exists "members read own message views"
  on public.message_views;
create policy "members read own message views"
  on public.message_views
  for select to authenticated
  using (user_id = auth.uid());

-- Recipient snapshots are internal implementation state. No client policies
-- and no client table grants are created here.

create or replace function public.mark_conversation_left(p_conversation_id uuid)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_mode text;
  v_updated integer;
begin
  if auth.uid() is null or not public.is_conversation_member(p_conversation_id) then
    raise exception 'You are not a member of this conversation';
  end if;

  select coalesce(s.mode, '12h') into v_mode
  from (select 1) seed
  left join public.conversation_disappearing_settings s
    on s.conversation_id = p_conversation_id;

  update public.message_views v
  set expires_at = case
    when v_mode = '12h' then now() + interval '12 hours'
    else now()
  end
  from public.messages m
  where v.message_id = m.id
    and m.conversation_id = p_conversation_id
    and v.user_id = auth.uid()
    and v.expires_at is null;

  get diagnostics v_updated = row_count;
  return v_updated;
end
$function$;

create or replace function public.mark_message_viewed(p_message_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_conversation_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select conversation_id into v_conversation_id
  from public.messages
  where id = p_message_id and deleted_for_everyone = false;

  if v_conversation_id is null
     or not public.is_conversation_member(v_conversation_id) then
    raise exception 'Message not found';
  end if;

  insert into public.message_view_recipients(message_id, user_id)
  select p_message_id, auth.uid()
  where exists (
    select 1 from public.messages
    where id = p_message_id and sender_id <> auth.uid()
  )
  on conflict do nothing;

  if not exists (
    select 1 from public.message_view_recipients
    where message_id = p_message_id and user_id = auth.uid()
  ) then
    return null;
  end if;

  insert into public.message_views(message_id, user_id, viewed_at, expires_at)
  values (p_message_id, auth.uid(), now(), null)
  on conflict (message_id, user_id) do nothing;

  return null;
end
$function$;

create or replace function public.message_expiry_ready(p_message_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select case
    when coalesce((
      select s.mode
      from public.conversation_disappearing_settings s
      join public.messages m on m.conversation_id = s.conversation_id
      where m.id = p_message_id
    ), '12h') = '12h'
      and exists (
        select 1 from public.messages m
        where m.id = p_message_id
          and m.created_at <= now() - interval '48 hours'
      )
      then true
    else
      exists (
        select 1 from public.message_view_recipients r
        where r.message_id = p_message_id
      )
      and not exists (
        select 1
        from public.message_view_recipients r
        where r.message_id = p_message_id
          and not exists (
            select 1 from public.message_views v
            where v.message_id = r.message_id and v.user_id = r.user_id
          )
      )
      and not exists (
        select 1 from public.message_views v
        where v.message_id = p_message_id and v.expires_at is null
      )
      and (
        select max(v.expires_at)
        from public.message_views v
        where v.message_id = p_message_id
      ) <= now()
  end
$function$;

create or replace function public.remove_disappearing_recipients_for_departed_member()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  delete from public.message_view_recipients r
  using public.messages m
  where r.message_id = m.id
    and m.conversation_id = old.conversation_id
    and r.user_id = old.user_id;

  return old;
end
$function$;

create or replace function public.snapshot_disappearing_recipients()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if coalesce((
    select s.mode
    from public.conversation_disappearing_settings s
    where s.conversation_id = new.conversation_id
  ), '12h') in ('immediate', '12h') then
    insert into public.message_view_recipients(message_id, user_id)
    select new.id, cm.user_id
    from public.conversation_members cm
    where cm.conversation_id = new.conversation_id
    on conflict do nothing;

    insert into public.message_views(message_id, user_id, viewed_at, expires_at)
    values (new.id, new.sender_id, now(), null)
    on conflict (message_id, user_id) do nothing;
  end if;

  return new;
end
$function$;

create or replace function public.apply_shorter_retention_immediately()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if new.mode = 'immediate' and old.mode = '12h' then
    update public.message_views v
    set expires_at = now()
    from public.messages m
    where v.message_id = m.id
      and m.conversation_id = new.conversation_id
      and v.expires_at is not null
      and not exists (
        select 1
        from public.message_view_recipients r
        where r.message_id = m.id
          and not exists (
            select 1
            from public.message_views x
            where x.message_id = r.message_id and x.user_id = r.user_id
          )
      );
  end if;

  return new;
end
$function$;

drop trigger if exists snapshot_disappearing_recipients on public.messages;
create trigger snapshot_disappearing_recipients
after insert on public.messages
for each row execute function public.snapshot_disappearing_recipients();

drop trigger if exists cleanup_departed_disappearing_recipients
  on public.conversation_members;
create trigger cleanup_departed_disappearing_recipients
after delete on public.conversation_members
for each row execute function public.remove_disappearing_recipients_for_departed_member();

drop trigger if exists apply_shorter_retention on public.conversation_disappearing_settings;
create trigger apply_shorter_retention
after update of mode on public.conversation_disappearing_settings
for each row execute function public.apply_shorter_retention_immediately();


create or replace function public.cleanup_expired_messages()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_deleted integer;
begin
  with ready as (
    select m.id
    from public.messages m
    where m.deleted_for_everyone = false
      and public.message_expiry_ready(m.id)
    for update of m skip locked
  )
  update public.messages m
  set reply_to_id = null
  where m.reply_to_id in (select id from ready);

  with ready as (
    select m.id from public.messages m
    where m.deleted_for_everyone = false
      and public.message_expiry_ready(m.id)
  )
  update public.messages m
  set forwarded_from = null
  where m.forwarded_from in (select id from ready);

  with ready as (
    select m.id from public.messages m
    where m.deleted_for_everyone = false
      and public.message_expiry_ready(m.id)
  )
  delete from public.message_pins p
  using ready r
  where p.message_id = r.id;

  with ready as (
    select m.id from public.messages m
    where m.deleted_for_everyone = false
      and public.message_expiry_ready(m.id)
  )
  delete from public.message_reactions x
  using ready r
  where x.message_id = r.id;

  with ready as (
    select m.id from public.messages m
    where m.deleted_for_everyone = false
      and public.message_expiry_ready(m.id)
  )
  delete from public.message_hidden h
  using ready r
  where h.message_id = r.id;

  with ready as (
    select m.id from public.messages m
    where m.deleted_for_everyone = false
      and public.message_expiry_ready(m.id)
  )
  delete from public.messages m
  using ready r
  where m.id = r.id;

  get diagnostics v_deleted = row_count;
  return v_deleted;
end
$function$;

revoke all on function public.cleanup_expired_messages() from public, anon, authenticated;

-- Match the observed callable surface: authenticated clients may call the
-- three user-facing RPCs. The expiry predicate and trigger functions remain
-- unavailable as direct RPCs.
revoke all on function public.mark_conversation_left(uuid) from public, anon;
revoke all on function public.mark_message_viewed(uuid) from public, anon;
revoke all on function public.message_expiry_ready(uuid) from public, anon, authenticated;
revoke all on function public.remove_disappearing_recipients_for_departed_member() from public, anon, authenticated;
revoke all on function public.snapshot_disappearing_recipients() from public, anon, authenticated;
revoke all on function public.apply_shorter_retention_immediately() from public, anon, authenticated;

grant execute on function public.mark_conversation_left(uuid) to authenticated;
grant execute on function public.mark_message_viewed(uuid) to authenticated;

create or replace function public.set_disappearing_mode(p_conversation_id uuid, p_mode text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_actor uuid;
  v_notice text;
begin
  v_actor := auth.uid();

  if v_actor is null or not public.is_conversation_member(p_conversation_id) then
    raise exception 'You are not a member of this conversation';
  end if;

  if p_mode not in ('immediate', '12h') then
    raise exception 'Invalid disappearing mode';
  end if;

  insert into public.conversation_disappearing_settings(
    conversation_id, mode, updated_by, updated_at
  )
  values (p_conversation_id, p_mode, v_actor, now())
  on conflict (conversation_id) do update
    set mode = excluded.mode, updated_by = excluded.updated_by, updated_at = now();

  insert into public.message_view_recipients(message_id, user_id)
  select m.id, cm.user_id
  from public.messages m
  join public.conversation_members cm
    on cm.conversation_id = m.conversation_id
  where m.conversation_id = p_conversation_id
    and m.deleted_for_everyone = false
  on conflict do nothing;

  if p_mode = 'immediate' then
    update public.message_views v
    set expires_at = now()
    from public.messages m
    where v.message_id = m.id
      and m.conversation_id = p_conversation_id
      and v.expires_at is not null
      and not exists (
        select 1
        from public.message_view_recipients r
        where r.message_id = m.id
          and not exists (
            select 1
            from public.message_views allv
            where allv.message_id = r.message_id and allv.user_id = r.user_id
          )
      );
  end if;

  v_notice := case
    when p_mode = 'immediate'
      then 'Chat retention changed to After Viewing. Messages disappear after everyone views and leaves the chat.'
    else 'Chat retention changed to 12 Hours After Viewing. Unread messages expire 48 hours after sending.'
  end;

  insert into public.messages(conversation_id, sender_id, content, is_system)
  values (p_conversation_id, v_actor, v_notice, true);
end
$function$;

revoke all on function public.set_disappearing_mode(uuid, text) from public, anon;
grant execute on function public.set_disappearing_mode(uuid, text) to authenticated;

-- Settings are read directly by authenticated members. Keep write access behind
-- the SECURITY DEFINER RPC so clients cannot forge updated_by or mode changes.
revoke all privileges on table public.conversation_disappearing_settings
  from public, anon, authenticated;
grant select on table public.conversation_disappearing_settings to authenticated;

-- Internal recipient snapshots are only maintained by owner-executed
-- SECURITY DEFINER functions/triggers. No client table privileges.
revoke all privileges on table public.message_view_recipients
  from public, anon, authenticated;

commit;
