-- Chatter: lock down the disappearing-message recipient snapshot.
--
-- The application does not access this table directly. It is read/written only
-- by SECURITY DEFINER routines owned by postgres and by SECURITY DEFINER
-- triggers. The client calls mark_message_viewed(), mark_conversation_left(),
-- and set_disappearing_mode(); these routines validate auth.uid() and
-- conversation membership before touching the internal recipient snapshot.
--
-- Deliberately create NO client policies and grant NO client table privileges.
-- This keeps the table inaccessible to anon/authenticated while allowing the
-- postgres-owned SECURITY DEFINER routines/triggers to maintain it.
--
-- Apply only after the production backup + isolated restore gate in docs/PLAN.md
-- has passed. This migration has NOT been applied to the live project.

begin;

alter table public.message_view_recipients enable row level security;

revoke all privileges on table public.message_view_recipients
  from public, anon, authenticated;

commit;
