-- Move the existing cleanup credential out of the cron command and into Supabase Vault.
-- The current Edge Function continues to accept the same value during this migration,
-- so the scheduled cleanup remains compatible while the function is redeployed.

do $migration$
declare
  v_job_id bigint;
  v_schedule text;
  v_existing_secret text;
  v_secret_id uuid;
begin
  select
    jobid,
    schedule,
    (regexp_match(
      command,
      $$'x-cleanup-secret'\s*,\s*'([^']+)'$$
    ))[1]
  into v_job_id, v_schedule, v_existing_secret
  from cron.job
  where jobname = 'oye-sun-message-media-storage-cleanup'
    and active = true;

  if v_job_id is null or v_schedule is null or v_existing_secret is null then
    raise exception 'Expected active media cleanup cron job with its existing credential was not found';
  end if;

  select id into v_secret_id
  from vault.secrets
  where name = 'oye_sun_cleanup_secret'
  limit 1;

  if v_secret_id is null then
    perform vault.create_secret(
      v_existing_secret,
      'oye_sun_cleanup_secret',
      'Credential used by the Oye Sun media cleanup Edge Function and cron job'
    );
  else
    perform vault.update_secret(
      v_secret_id,
      v_existing_secret,
      'oye_sun_cleanup_secret',
      'Credential used by the Oye Sun media cleanup Edge Function and cron job'
    );
  end if;

  create or replace function public.get_oye_sun_cleanup_secret()
  returns text
  language sql
  security definer
  set search_path = ''
  as $function$
    select decrypted_secret
    from vault.decrypted_secrets
    where name = 'oye_sun_cleanup_secret'
    limit 1;
  $function$;

  revoke all on function public.get_oye_sun_cleanup_secret() from public, anon, authenticated;
  grant execute on function public.get_oye_sun_cleanup_secret() to service_role;

  perform cron.unschedule(v_job_id);

  perform cron.schedule(
    'oye-sun-message-media-storage-cleanup',
    v_schedule,
    $job$
      select net.http_post(
        url := 'https://dwkmiilbnovqngqwolap.supabase.co/functions/v1/cleanup-message-media',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-cleanup-secret', (
            select decrypted_secret
            from vault.decrypted_secrets
            where name = 'oye_sun_cleanup_secret'
          )
        ),
        body := '{}'::jsonb
      );
    $job$
  );
end;
$migration$;
