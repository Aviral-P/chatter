-- Scope call initiation to the exact direct conversation and require ringing inserts.
drop policy if exists "conversation members can initiate calls" on public.calls;
create policy "conversation members can initiate calls" on public.calls for insert to authenticated
  with check (
    caller_id=auth.uid()
    and public.is_conversation_member(calls.conversation_id)
    and exists (
      select 1 from public.conversation_members cm
      where cm.conversation_id=calls.conversation_id
        and cm.user_id=calls.callee_id
    )
    and exists (
      select 1 from public.conversations c
      where c.id=calls.conversation_id and c.type='direct'
    )
    and status='ringing'
  );
