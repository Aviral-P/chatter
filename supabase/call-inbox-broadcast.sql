-- Oye Sun: deliver incoming-call invitations through private Realtime Broadcast.
-- Postgres Changes and private Broadcast are separate Realtime transports.
-- This trigger sends a private broadcast to the callee's inbox after a call row is created.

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

-- Make every relationship in the insert check explicitly reference the new call row.
drop policy if exists "conversation members can initiate calls" on public.calls;
create policy "conversation members can initiate calls"
on public.calls
for insert
to authenticated
with check (
  calls.caller_id = (select auth.uid())
  and public.is_conversation_member(calls.conversation_id)
  and exists (
    select 1
    from public.conversation_members cm
    where cm.conversation_id = calls.conversation_id
      and cm.user_id = calls.callee_id
  )
  and exists (
    select 1
    from public.conversations c
    where c.id = calls.conversation_id
      and c.type = 'direct'
  )
);
