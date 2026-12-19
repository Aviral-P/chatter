-- Remove default PUBLIC execution from SECURITY DEFINER helpers.
-- Preserve the explicit application/cron grants required by the current app.
revoke execute on function public.are_friends(uuid, uuid) from public;
revoke execute on function public.cleanup_expired_statuses() from public;
revoke execute on function public.remove_disappearing_recipients_for_departed_member() from public;

-- Keep authenticated access to are_friends() because RLS policies call it.
-- Keep postgres/service_role access to cleanup_expired_statuses() for scheduled maintenance.
-- The disappearing-recipient function is invoked by its existing DELETE trigger;
-- trigger execution does not depend on callers having direct EXECUTE permission.
