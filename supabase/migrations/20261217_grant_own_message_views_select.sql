-- Chatter: restore the authenticated read path for per-user message expiry metadata.
--
-- The client reads only its own rows from public.message_views in App.tsx.
-- RLS is already enabled and the live policy restricts SELECT to user_id=auth.uid().
-- PostgreSQL table privileges are a separate gate: without SELECT, the policy
-- cannot make the PostgREST query succeed. This migration grants SELECT only;
-- it does not grant INSERT/UPDATE/DELETE to clients.
--
-- Apply only after the backup + isolated restore gate in docs/PLAN.md and after
-- verifying this migration against an isolated staging restore. NOT applied live.

begin;

grant select on table public.message_views to authenticated;
revoke all privileges on table public.message_views from anon;

commit;
