-- StreakFlow Web - Explicit Postgres Role Grants for Supabase
-- Run this in Supabase SQL Editor if your project returns 42501 permission denied.
-- RLS policies still strictly enforce user_id = auth.uid() on every user table.

grant usage on schema public to anon, authenticated, service_role;

-- Authenticated user tables (protected by Row Level Security: user_id = auth.uid())
grant select, insert, update, delete on table public.profiles to authenticated;
grant select, insert, update, delete on table public.tasks to authenticated;
grant select, insert, delete on table public.completion_history to authenticated;
grant select, insert, update, delete on table public.reminders to authenticated;
grant select, insert, update, delete on table public.push_subscriptions to authenticated;

-- Server-only role needs full table privileges (bypasses RLS)
grant all privileges on table public.profiles to service_role;
grant all privileges on table public.tasks to service_role;
grant all privileges on table public.completion_history to service_role;
grant all privileges on table public.reminders to service_role;
grant all privileges on table public.push_subscriptions to service_role;
grant all privileges on table public.auth_attempts to service_role;

-- Ensure client roles have NO access to server-only auth_attempts
revoke all on table public.auth_attempts from public, anon, authenticated;

-- Ensure anonymous visitors cannot read/write any user tables
revoke all on table public.profiles from anon;
revoke all on table public.tasks from anon;
revoke all on table public.completion_history from anon;
revoke all on table public.reminders from anon;
revoke all on table public.push_subscriptions from anon;
