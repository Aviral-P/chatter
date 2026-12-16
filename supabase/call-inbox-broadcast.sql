-- The call inbox uses Postgres Changes on public.calls.
-- The table is already included in supabase_realtime and SELECT is restricted
-- to the caller and callee by the "call participants can read calls" RLS policy.
-- Remove the earlier experimental Broadcast inbox objects if they exist.
drop trigger if exists calls_broadcast_invite on public.calls;
drop function if exists public.broadcast_call_invite();
drop policy if exists "users can subscribe to their own call inbox" on realtime.messages;
