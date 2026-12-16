-- Oye Sun: one-to-one call records. Run after schema.sql in Supabase SQL Editor.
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
  with check (caller_id=auth.uid() and public.is_conversation_member(conversation_id)
    and exists(select 1 from public.conversation_members cm where cm.conversation_id=conversation_id and cm.user_id=callee_id)
    and exists(select 1 from public.conversations c where c.id=conversation_id and c.type='direct'));
drop policy if exists "participants can update call status" on public.calls;
create policy "participants can update call status" on public.calls for update to authenticated
  using (caller_id=auth.uid() or callee_id=auth.uid())
  with check (caller_id=auth.uid() or callee_id=auth.uid());
grant select, insert, update on public.calls to authenticated;
