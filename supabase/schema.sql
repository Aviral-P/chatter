-- CHATTER — Supabase schema
-- Run this complete script in Supabase SQL Editor on a fresh project.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique,
  username text unique not null check (char_length(username) between 3 and 20),
  display_name text not null default 'New friend',
  avatar_url text,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check(status in ('pending','accepted','declined','blocked')),
  created_at timestamptz not null default now(),
  unique(requester_id, addressee_id),
  check(requester_id <> addressee_id)
);

create table if not exists public.status_updates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text,
  media_path text,
  media_type text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  check(content is not null or media_path is not null)
);
create index if not exists status_updates_user_created_idx on public.status_updates(user_id,created_at desc);
create index if not exists status_updates_expiry_idx on public.status_updates(expires_at);
create table if not exists public.status_views (
  status_id uuid not null references public.status_updates(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key(status_id,viewer_id)
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  type text not null check(type in ('direct','group')),
  name text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check(role in ('admin','member')),
  last_read_at timestamptz,
  joined_at timestamptz not null default now(),
  primary key(conversation_id,user_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id),
  content text,
  media_url text,
  media_path text,
  media_type text,
  deleted_for_everyone boolean not null default false,
  reply_to_id uuid references public.messages(id) on delete set null,
  edited_at timestamptz,
  forwarded_from uuid references public.messages(id) on delete set null,
  created_at timestamptz not null default now(),
  check(content is not null or media_url is not null or deleted_for_everyone)
);
alter table public.messages add column if not exists media_path text;
create index if not exists messages_conversation_created_idx on public.messages(conversation_id,created_at desc);
create index if not exists messages_media_path_idx on public.messages(media_path) where media_path is not null;

create table if not exists public.message_hidden (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(message_id,user_id)
);

create table if not exists public.message_reactions (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (emoji in ('❤️','😂','😮','😢','👍','🔥','🎉','🙏')),
  created_at timestamptz not null default now(),
  primary key(message_id,user_id)
);
create index if not exists message_reactions_message_idx on public.message_reactions(message_id);

create table if not exists public.message_pins (
  message_id uuid primary key references public.messages(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  pinned_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint message_pins_message_conversation_unique unique(message_id, conversation_id)
);
create index if not exists message_pins_conversation_created_idx on public.message_pins(conversation_id, created_at desc);


create or replace function public.is_conversation_member(cid uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.conversation_members where conversation_id=cid and user_id=auth.uid()) $$;

create or replace function public.is_friend(other uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(
  select 1 from public.friendships where status='accepted'
  and ((requester_id=auth.uid() and addressee_id=other) or (requester_id=other and addressee_id=auth.uid()))
) $$;

create or replace function public.are_friends(a uuid,b uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(
 select 1 from public.friendships f where f.status='accepted'
 and ((f.requester_id=a and f.addressee_id=b) or (f.requester_id=b and f.addressee_id=a))
) $$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public
as $$
declare base_username text;
begin
  base_username := lower(regexp_replace(coalesce(new.raw_user_meta_data->>'username',''), '[^a-zA-Z0-9_]', '', 'g'));
  if base_username = '' then base_username := 'user_' || substr(new.id::text,1,8); end if;
  insert into public.profiles(id,email,username,display_name)
  values(new.id,new.email,base_username,coalesce(new.raw_user_meta_data->>'display_name',split_part(new.email,'@',1)))
  on conflict(id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

create or replace function public.search_profiles(term text)
returns setof public.profiles language sql stable security definer set search_path=public
as $$ select * from public.profiles where auth.uid() is not null and (username ilike term||'%' or email ilike term||'%') limit 20 $$;

create or replace function public.get_or_create_dm(other_user uuid)
returns uuid language plpgsql security definer set search_path=public
as $$
declare cid uuid;
begin
  if auth.uid() is null or other_user=auth.uid() or not public.is_friend(other_user) then
    raise exception 'You can only message an accepted friend';
  end if;
  select c.id into cid from public.conversations c
  join public.conversation_members a on a.conversation_id=c.id and a.user_id=auth.uid()
  join public.conversation_members b on b.conversation_id=c.id and b.user_id=other_user
  where c.type='direct' limit 1;
  if cid is null then
    insert into public.conversations(type,created_by) values('direct',auth.uid()) returning id into cid;
    insert into public.conversation_members(conversation_id,user_id,role)
    values(cid,auth.uid(),'member'),(cid,other_user,'member');
  end if;
  return cid;
end $$;

create or replace function public.get_unread_message_counts()
returns table (conversation_id uuid, unread_count bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    cm.conversation_id,
    count(m.id)::bigint as unread_count
  from public.conversation_members cm
  left join public.messages m
    on m.conversation_id = cm.conversation_id
   and m.sender_id <> (select auth.uid())
   and m.created_at > coalesce(cm.last_read_at, '-infinity'::timestamptz)
   and m.deleted_for_everyone = false
   and not exists (
     select 1 from public.message_hidden mh
     where mh.message_id = m.id and mh.user_id = (select auth.uid())
   )
  where cm.user_id = (select auth.uid())
  group by cm.conversation_id;
$$;

alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.message_hidden enable row level security;
alter table public.message_reactions enable row level security;
alter table public.message_pins enable row level security;
alter table public.status_updates enable row level security;
alter table public.status_views enable row level security;

create policy "profiles visible to signed in users" on public.profiles for select to authenticated using(true);
create policy "users insert own profile" on public.profiles for insert to authenticated with check(id=auth.uid());
create policy "users update own profile" on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());

create policy "friendship participants read" on public.friendships for select to authenticated using(requester_id=auth.uid() or addressee_id=auth.uid());
create policy "friends read active statuses" on public.status_updates for select to authenticated
using(expires_at>now() and (user_id=auth.uid() or public.are_friends(user_id,auth.uid())));
create policy "users create own statuses" on public.status_updates for insert to authenticated
with check(user_id=auth.uid() and expires_at>now() and expires_at<=now()+interval '24 hours 1 minute');
create policy "users delete own statuses" on public.status_updates for delete to authenticated using(user_id=auth.uid());
create policy "status owners and viewers read views" on public.status_views for select to authenticated
using(viewer_id=auth.uid() or exists(select 1 from public.status_updates s where s.id=status_id and s.user_id=auth.uid()));
create policy "friends record status views" on public.status_views for insert to authenticated
with check(viewer_id=auth.uid() and exists(select 1 from public.status_updates s where s.id=status_id and s.expires_at>now() and (s.user_id=auth.uid() or public.are_friends(s.user_id,auth.uid()))));
grant select,insert,delete on public.status_updates to authenticated;
grant select,insert on public.status_views to authenticated;
grant execute on function public.are_friends(uuid,uuid) to authenticated;
create policy "send friend request" on public.friendships for insert to authenticated with check(requester_id=auth.uid() and addressee_id<>auth.uid());
create policy "recipient can respond" on public.friendships for update to authenticated using(addressee_id=auth.uid()) with check(addressee_id=auth.uid());

create policy "members read conversations" on public.conversations for select to authenticated using(public.is_conversation_member(id));
create policy "signed in users create conversations" on public.conversations for insert to authenticated with check(created_by=auth.uid());
create policy "members read membership" on public.conversation_members for select to authenticated using(public.is_conversation_member(conversation_id));
create policy "creator adds first member" on public.conversation_members for insert to authenticated
  with check(user_id=auth.uid() or exists(select 1 from public.conversations c where c.id=conversation_id and c.created_by=auth.uid()));
create policy "group admins add participants" on public.conversation_members for insert to authenticated
  with check(exists(select 1 from public.conversation_members cm where cm.conversation_id=conversation_id and cm.user_id=auth.uid() and cm.role='admin'));
create policy "users update own membership" on public.conversation_members for update to authenticated
  using(user_id=auth.uid()) with check(user_id=auth.uid());

create policy "members read messages" on public.messages for select to authenticated using(public.is_conversation_member(conversation_id));
create policy "members send messages" on public.messages for insert to authenticated
  with check(sender_id=auth.uid() and public.is_conversation_member(conversation_id));
create policy "sender deletes for everyone" on public.messages for update to authenticated
  using(sender_id=auth.uid() and public.is_conversation_member(conversation_id))
  with check(sender_id=auth.uid() and public.is_conversation_member(conversation_id));

create policy "users read own hidden messages" on public.message_hidden for select to authenticated using(user_id=auth.uid());
create policy "users hide messages for self" on public.message_hidden for insert to authenticated
  with check(user_id=auth.uid() and exists(select 1 from public.messages m where m.id=message_id and public.is_conversation_member(m.conversation_id)));

create policy "conversation members read message reactions" on public.message_reactions
  for select to authenticated using (exists(select 1 from public.messages m where m.id=message_id and public.is_conversation_member(m.conversation_id)));
create policy "members add own message reactions" on public.message_reactions
  for insert to authenticated with check (user_id=auth.uid() and exists(select 1 from public.messages m where m.id=message_id and public.is_conversation_member(m.conversation_id)));
create policy "users update own message reactions" on public.message_reactions
  for update to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid() and exists(select 1 from public.messages m where m.id=message_id and public.is_conversation_member(m.conversation_id)));
create policy "users remove own message reactions" on public.message_reactions
  for delete to authenticated using (user_id=auth.uid());
grant select, insert, update, delete on public.message_reactions to authenticated;

create policy "members read pinned messages" on public.message_pins for select to authenticated
  using (public.is_conversation_member(conversation_id));
create policy "members pin messages" on public.message_pins for insert to authenticated
  with check (pinned_by=auth.uid() and public.is_conversation_member(conversation_id)
    and exists(select 1 from public.messages m where m.id=message_id and m.conversation_id=conversation_id and m.deleted_for_everyone=false));
create policy "members unpin messages" on public.message_pins for delete to authenticated
  using (public.is_conversation_member(conversation_id));
grant select, insert, delete on public.message_pins to authenticated;


do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='message_reactions') then
    alter publication supabase_realtime add table public.message_reactions;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='message_pins') then
    alter publication supabase_realtime add table public.message_pins;
  end if;
end $$;

grant execute on function public.search_profiles(text) to authenticated;
grant execute on function public.get_or_create_dm(uuid) to authenticated;
revoke all on function public.get_unread_message_counts() from public, anon;
grant execute on function public.get_unread_message_counts() to authenticated;

-- Avatars remain public; chat attachments are private and served via short-lived signed URLs.
insert into storage.buckets(id,name,public)
values('avatars','avatars',true),('chat-media','chat-media',false)
on conflict(id) do update set public=excluded.public;

create policy "authenticated upload avatars" on storage.objects for insert to authenticated
  with check(bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "authenticated update own avatars" on storage.objects for update to authenticated
  using(bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text)
  with check(bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "authenticated upload chat media" on storage.objects for insert to authenticated
  with check(bucket_id='chat-media' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "authenticated read chat media in conversations" on storage.objects for select to authenticated
  using (
    bucket_id='chat-media'
    and exists (
      select 1 from public.messages m
      where m.media_path=storage.objects.name
        and m.deleted_for_everyone=false
        and public.is_conversation_member(m.conversation_id)
    )
  );
insert into storage.buckets(id,name,public) values('status-media','status-media',false)
on conflict(id) do update set public=false;
create policy "users upload own status media" on storage.objects for insert to authenticated
  with check(bucket_id='status-media' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "friends read status media" on storage.objects for select to authenticated
  using(bucket_id='status-media' and exists(
    select 1 from public.status_updates s where s.media_path=storage.objects.name and s.expires_at>now()
    and (s.user_id=auth.uid() or public.are_friends(s.user_id,auth.uid()))
  ));

-- After running this script, enable Realtime for public.messages in Database > Replication.
