-- Oye Sun: one-to-one call records and private WebRTC signaling.
-- Run this migration after the existing schema.sql in Supabase SQL Editor.
create table if not exists public.calls (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  caller_id uuid not null references public.profiles(id) on delete cascade,
  callee_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('audio','video')),
  status text not null default 'ringing' check (status in ('ringing','accepted','declined','ended','missed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (caller_id <> callee_id)
);
create index if not exists calls_callee_created_idx on public.calls(callee_id, created_at desc);
create index if not exists calls_caller_created_idx on public.calls(caller_id, created_at desc);

alter table public.calls enable row level security;
drop policy if exists "call participants can read calls" on public.calls;
create policy "call participants can read calls" on public.calls for select to authenticated
  using (caller_id=auth.uid() or callee_id=auth.uid());
drop policy if exists "conversation members can initiate calls" on public.calls;
create policy "conversation members can initiate calls" on public.calls for insert to authenticated
  with check (
    caller_id=auth.uid()
    and public.is_conversation_member(conversation_id)
    and exists(select 1 from public.conversation_members cm where cm.conversation_id=conversation_id and cm.user_id=callee_id)
    and exists(select 1 from public.conversations c where c.id=conversation_id and c.type='direct')
  );
drop policy if exists "participants can update call status" on public.calls;
create policy "participants can update call status" on public.calls for update to authenticated
  using (caller_id=auth.uid() or callee_id=auth.uid())
  with check (caller_id=auth.uid() or callee_id=auth.uid());

-- Clients may update only status/timestamp, not reassign call participants or conversations.
revoke all on public.calls from anon, authenticated;
grant select, insert on public.calls to authenticated;
grant update(status, updated_at) on public.calls to authenticated;

-- Realtime INSERT notifications are used for incoming-call invitations.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname='supabase_realtime' and schemaname='public' and tablename='calls'
  ) then
    alter publication supabase_realtime add table public.calls;
  end if;
end $$;

-- WebRTC signaling travels only on private channels scoped to a call ID.
drop policy if exists "call participants receive private signaling" on realtime.messages;
create policy "call participants receive private signaling" on realtime.messages
  for select to authenticated
  using (
    extension='broadcast'
    and exists (
      select 1 from public.calls c
      where realtime.topic() = 'oye-sun-call-' || c.id::text
        and (c.caller_id=auth.uid() or c.callee_id=auth.uid())
    )
  );
drop policy if exists "call participants send private signaling" on realtime.messages;
create policy "call participants send private signaling" on realtime.messages
  for insert to authenticated
  with check (
    extension='broadcast'
    and exists (
      select 1 from public.calls c
      where realtime.topic() = 'oye-sun-call-' || c.id::text
        and (c.caller_id=auth.uid() or c.callee_id=auth.uid())
    )
  );

-- A user may join only their own call-inbox topic (used for Postgres INSERT notifications).
drop policy if exists "users can subscribe to their own call inbox" on realtime.messages;
create policy "users can subscribe to their own call inbox" on realtime.messages
  for select to authenticated
  using (
    extension='broadcast'
    and realtime.topic() = 'oye-sun-call-inbox-' || auth.uid()::text
  );


-- Deliver incoming-call invitations through the callee's private Broadcast inbox.
create or replace function public.broadcast_call_invite()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send(
    jsonb_build_object('record', to_jsonb(new)),
    'call-invite',
    'oye-sun-call-inbox-' || new.callee_id::text,
    true
  );
  return new;
end;
$$;

revoke all on function public.broadcast_call_invite() from public, anon, authenticated;

drop trigger if exists calls_broadcast_invite on public.calls;
create trigger calls_broadcast_invite
after insert on public.calls
for each row
execute function public.broadcast_call_invite();
