-- Runs the synchronisation every 5 minutes from Supabase (Vercel Hobby only allows one run a day).
-- Paste in the Supabase SQL Editor, after replacing the two <…>. Never commit the filled-in version.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select vault.create_secret('<CRON_SECRET, same value as in Vercel>', 'haven_cron_secret');

select cron.schedule('haven-mls', '*/5 * * * *', $$
  select net.http_get(
    url := 'https://<HAVEN address>/api/cron/mls',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'haven_cron_secret')),
    timeout_milliseconds := 60000)
$$);

-- Check:  select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;
--         select status_code, content from net._http_response order by created desc limit 5;   -- 200 expected
-- Stop:   select cron.unschedule('haven-mls');
