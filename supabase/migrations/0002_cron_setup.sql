-- StreakFlow Web - Scheduled Reminder Dispatch via pg_cron + pg_net
-- Run this AFTER deploying your Next.js app to Vercel and setting CRON_SECRET.
-- Replace <YOUR_SITE_URL> and <YOUR_CRON_SECRET> before executing.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Optional: store secrets in Supabase Vault instead of inline SQL:
-- select vault.create_secret('https://your-domain.vercel.app', 'streakflow_site_url');
-- select vault.create_secret('your-cron-secret', 'streakflow_cron_secret');

select cron.schedule(
  'streakflow-dispatch-reminders',
  '* * * * *',
  $$
  select
    net.http_post(
      url := 'https://<YOUR_SITE_URL>/api/cron/reminders',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer <YOUR_CRON_SECRET>'
      ),
      body := '{}'::jsonb
    ) as request_id;
  $$
);

-- To inspect scheduled jobs:
-- select * from cron.job;
-- To remove the job:
-- select cron.unschedule('streakflow-dispatch-reminders');
