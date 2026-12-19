-- Restrict authenticated UPDATE privileges to fields used by the current UI.
-- Revoke table-level UPDATE first; column-level revokes alone cannot override
-- a table-level grant. RLS still decides which rows a user may update.

revoke update on table public.friendships from authenticated;
revoke update (id, requester_id, addressee_id, status, created_at)
  on table public.friendships from authenticated;
grant update (status) on table public.friendships to authenticated;

revoke update on table public.messages from authenticated;
revoke update (
  id, conversation_id, sender_id, content, media_url, media_type,
  deleted_for_everyone, created_at, reply_to_id, edited_at,
  forwarded_from, media_path
) on table public.messages from authenticated;

-- The client currently supports editing message text and deleting a message
-- for everyone (which clears the visible media URL/type).
grant update (
  content, media_url, media_type, deleted_for_everyone, edited_at
) on table public.messages to authenticated;

-- A friend request can only be answered while pending, and only with a
-- terminal response. This prevents changing accepted/declined rows or using
-- the recipient update path to create a blocked relationship.
drop policy if exists "recipient can respond" on public.friendships;
create policy "recipient can respond" on public.friendships
  for update to authenticated
  using (addressee_id = auth.uid() and status = 'pending')
  with check (
    addressee_id = auth.uid()
    and status in ('accepted', 'declined')
  );

-- A sender may edit or delete only their own live messages. Once deleted,
-- the row cannot be edited or undeleted through the client update path.
drop policy if exists "sender deletes for everyone" on public.messages;
create policy "sender updates own live messages" on public.messages
  for update to authenticated
  using (
    sender_id = auth.uid()
    and public.is_conversation_member(conversation_id)
    and deleted_for_everyone = false
  )
  with check (
    sender_id = auth.uid()
    and public.is_conversation_member(conversation_id)
  );
