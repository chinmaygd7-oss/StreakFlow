-- StreakFlow Web - Initial Database Schema & Security Policies
-- Apply this migration in Supabase SQL Editor or via Supabase CLI (`supabase db push`).

create extension if not exists pgcrypto;

-- 1. Profiles (extends auth.users)
create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) between 1 and 80),
  email text not null,
  theme text not null default 'system' check (theme in ('light', 'dark', 'system')),
  timezone text not null default 'UTC',
  created_at timestamptz not null default now()
);

create unique index if not exists profiles_email_lower_idx
  on public.profiles (lower(email));

-- Automatically create profile row when a new auth.users entry is inserted
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
begin
  v_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    split_part(coalesce(new.email, 'User'), '@', 1)
  );
  v_name := left(v_name, 80);

  insert into public.profiles (user_id, full_name, email, theme, timezone)
  values (
    new.id,
    v_name,
    lower(coalesce(new.email, '')),
    'system',
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'timezone'), ''), 'UTC')
  )
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. Tasks
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 100),
  is_repetitive boolean not null default false,
  is_completed boolean not null default false,
  completed_at timestamptz,
  repeat_start_date date,
  longest_streak integer not null default 0 check (longest_streak >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tasks_id_user_unique unique (id, user_id)
);

create index if not exists tasks_user_id_idx on public.tasks (user_id);

-- 3. Completion History (at most one row per task per calendar date)
create table if not exists public.completion_history (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  completion_date date not null,
  created_at timestamptz not null default now(),
  constraint completion_history_task_date_unique unique (task_id, completion_date),
  constraint completion_history_task_owner_fk
    foreign key (task_id, user_id)
    references public.tasks (id, user_id)
    on delete cascade
);

create index if not exists completion_history_user_date_idx
  on public.completion_history (user_id, completion_date desc);

-- 4. Reminders (at most one reminder configuration per task)
create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null unique,
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null check (type in ('timer', 'datetime', 'daily')),
  scheduled_at timestamptz,
  daily_time time,
  timer_minutes integer check (timer_minutes is null or timer_minutes >= 1),
  enabled boolean not null default true,
  retry_count integer not null default 0 check (retry_count >= 0),
  last_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reminders_task_owner_fk
    foreign key (task_id, user_id)
    references public.tasks (id, user_id)
    on delete cascade
);

create index if not exists reminders_due_idx
  on public.reminders (enabled, scheduled_at)
  where enabled = true and scheduled_at is not null;

-- 5. Web Push Subscriptions
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth_key text not null,
  created_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_idx
  on public.push_subscriptions (user_id);

-- 6. Auth Attempts (SERVER ONLY — no client policies)
create table if not exists public.auth_attempts (
  email_hash text not null,
  purpose text not null check (purpose in ('signup', 'login', 'recovery')),
  attempts integer not null default 0 check (attempts >= 0),
  sent_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (email_hash, purpose)
);

-- Keep updated_at current
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists tasks_set_updated_at on public.tasks;
create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

drop trigger if exists reminders_set_updated_at on public.reminders;
create trigger reminders_set_updated_at
  before update on public.reminders
  for each row execute function public.set_updated_at();

-- Enable Row Level Security on every table
alter table public.profiles enable row level security;
alter table public.tasks enable row level security;
alter table public.completion_history enable row level security;
alter table public.reminders enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.auth_attempts enable row level security;

-- Profiles RLS
create policy "profiles_select_own" on public.profiles
  for select using (user_id = auth.uid());
create policy "profiles_insert_own" on public.profiles
  for insert with check (user_id = auth.uid());
create policy "profiles_update_own" on public.profiles
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "profiles_delete_own" on public.profiles
  for delete using (user_id = auth.uid());

-- Tasks RLS
create policy "tasks_select_own" on public.tasks
  for select using (user_id = auth.uid());
create policy "tasks_insert_own" on public.tasks
  for insert with check (user_id = auth.uid());
create policy "tasks_update_own" on public.tasks
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "tasks_delete_own" on public.tasks
  for delete using (user_id = auth.uid());

-- Completion History RLS
create policy "completion_history_select_own" on public.completion_history
  for select using (user_id = auth.uid());
create policy "completion_history_insert_own" on public.completion_history
  for insert with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.tasks t
      where t.id = task_id and t.user_id = auth.uid()
    )
  );
create policy "completion_history_delete_own" on public.completion_history
  for delete using (user_id = auth.uid());

-- Reminders RLS
create policy "reminders_select_own" on public.reminders
  for select using (user_id = auth.uid());
create policy "reminders_insert_own" on public.reminders
  for insert with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.tasks t
      where t.id = task_id and t.user_id = auth.uid()
    )
  );
create policy "reminders_update_own" on public.reminders
  for update using (user_id = auth.uid()) with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.tasks t
      where t.id = task_id and t.user_id = auth.uid()
    )
  );
create policy "reminders_delete_own" on public.reminders
  for delete using (user_id = auth.uid());

-- Push Subscriptions RLS
create policy "push_subscriptions_select_own" on public.push_subscriptions
  for select using (user_id = auth.uid());
create policy "push_subscriptions_insert_own" on public.push_subscriptions
  for insert with check (user_id = auth.uid());
create policy "push_subscriptions_update_own" on public.push_subscriptions
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "push_subscriptions_delete_own" on public.push_subscriptions
  for delete using (user_id = auth.uid());

-- Explicitly revoke direct access to auth_attempts from client roles
revoke all on public.auth_attempts from anon, authenticated;

-- Explicit role grants (required on newer Supabase projects with hardened defaults)
grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on table public.profiles to authenticated;
grant select, insert, update, delete on table public.tasks to authenticated;
grant select, insert, delete on table public.completion_history to authenticated;
grant select, insert, update, delete on table public.reminders to authenticated;
grant select, insert, update, delete on table public.push_subscriptions to authenticated;

grant all privileges on table public.profiles to service_role;
grant all privileges on table public.tasks to service_role;
grant all privileges on table public.completion_history to service_role;
grant all privileges on table public.reminders to service_role;
grant all privileges on table public.push_subscriptions to service_role;
grant all privileges on table public.auth_attempts to service_role;

revoke all on table public.auth_attempts from public, anon, authenticated;
revoke all on table public.profiles from anon;
revoke all on table public.tasks from anon;
revoke all on table public.completion_history from anon;
revoke all on table public.reminders from anon;
revoke all on table public.push_subscriptions from anon;

-- Atomic RPC: claim due reminders using FOR UPDATE SKIP LOCKED (service role only)
create or replace function public.claim_due_reminders(p_limit integer default 50)
returns table (
  reminder_id uuid,
  task_id uuid,
  user_id uuid,
  task_name text,
  is_repetitive boolean,
  is_completed boolean,
  reminder_type text,
  scheduled_at timestamptz,
  daily_time time,
  retry_count integer,
  timezone text
)
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with claimed as (
    select r.id
    from public.reminders r
    where r.enabled = true
      and r.scheduled_at is not null
      and r.scheduled_at <= now()
    order by r.scheduled_at asc
    limit p_limit
    for update skip locked
  )
  select
    r.id as reminder_id,
    r.task_id,
    r.user_id,
    t.name as task_name,
    t.is_repetitive,
    t.is_completed,
    r.type as reminder_type,
    r.scheduled_at,
    r.daily_time,
    r.retry_count,
    coalesce(p.timezone, 'UTC') as timezone
  from claimed c
  join public.reminders r on r.id = c.id
  join public.tasks t on t.id = r.task_id
  left join public.profiles p on p.user_id = r.user_id;
end;
$$;

revoke all on function public.claim_due_reminders(integer) from public, anon, authenticated;
grant execute on function public.claim_due_reminders(integer) to service_role;

-- Atomic RPC: create task and optional reminder in one transaction
create or replace function public.create_task_with_reminder(
  p_name text,
  p_is_repetitive boolean,
  p_repeat_start_date date,
  p_reminder_enabled boolean default false,
  p_reminder_type text default null,
  p_scheduled_at timestamptz default null,
  p_daily_time time default null,
  p_timer_minutes integer default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_task_id uuid;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  insert into public.tasks (user_id, name, is_repetitive, repeat_start_date)
  values (v_uid, trim(p_name), p_is_repetitive, case when p_is_repetitive then p_repeat_start_date else null end)
  returning id into v_task_id;

  if p_reminder_enabled and p_reminder_type is not null then
    insert into public.reminders (
      task_id, user_id, type, scheduled_at, daily_time, timer_minutes, enabled
    )
    values (
      v_task_id, v_uid, p_reminder_type, p_scheduled_at, p_daily_time, p_timer_minutes, true
    );
  end if;

  return v_task_id;
end;
$$;

grant execute on function public.create_task_with_reminder(text, boolean, date, boolean, text, timestamptz, time, integer) to authenticated;

-- Atomic RPC: update task and reminder in one transaction
create or replace function public.update_task_with_reminder(
  p_task_id uuid,
  p_name text,
  p_is_repetitive boolean,
  p_today date,
  p_reminder_enabled boolean default false,
  p_reminder_type text default null,
  p_scheduled_at timestamptz default null,
  p_daily_time time default null,
  p_timer_minutes integer default null
)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_existing public.tasks%rowtype;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_existing
  from public.tasks
  where id = p_task_id and user_id = v_uid
  for update;

  if not found then
    return false;
  end if;

  -- Switching from one-time to daily: set repeat_start_date to today and record today if already completed
  if not v_existing.is_repetitive and p_is_repetitive then
    update public.tasks
    set name = trim(p_name),
        is_repetitive = true,
        repeat_start_date = coalesce(repeat_start_date, p_today)
    where id = p_task_id and user_id = v_uid;

    if v_existing.is_completed then
      insert into public.completion_history (task_id, user_id, completion_date)
      values (p_task_id, v_uid, p_today)
      on conflict (task_id, completion_date) do nothing;
    end if;
  elsif v_existing.is_repetitive and not p_is_repetitive then
    -- Switching from daily to one-time keeps history hidden (never deleted)
    update public.tasks
    set name = trim(p_name),
        is_repetitive = false
    where id = p_task_id and user_id = v_uid;
  else
    update public.tasks
    set name = trim(p_name)
    where id = p_task_id and user_id = v_uid;
  end if;

  if p_reminder_enabled and p_reminder_type is not null then
    insert into public.reminders (
      task_id, user_id, type, scheduled_at, daily_time, timer_minutes, enabled, retry_count
    )
    values (
      p_task_id, v_uid, p_reminder_type, p_scheduled_at, p_daily_time, p_timer_minutes, true, 0
    )
    on conflict (task_id) do update
      set type = excluded.type,
          scheduled_at = excluded.scheduled_at,
          daily_time = excluded.daily_time,
          timer_minutes = excluded.timer_minutes,
          enabled = true,
          retry_count = 0,
          updated_at = now();
  else
    delete from public.reminders
    where task_id = p_task_id and user_id = v_uid;
  end if;

  return true;
end;
$$;

grant execute on function public.update_task_with_reminder(uuid, text, boolean, date, boolean, text, timestamptz, time, integer) to authenticated;
