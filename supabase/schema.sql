-- MoneyTrack — Supabase schema
-- Run this whole file in the Supabase SQL editor (Dashboard → SQL → New query).
-- Safe to re-run: tables/indexes use IF NOT EXISTS and policies/triggers are recreated.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  name        text not null default '',
  email       text not null default '',
  avatar_url  text not null default '',
  currency    text not null default 'KZT' check (currency in ('KZT', 'USD', 'EUR', 'RUB')),
  language    text not null default 'ru'  check (language in ('ru', 'kk', 'en')),
  theme       text not null default 'system' check (theme in ('light', 'dark', 'system')),
  preferences jsonb not null default jsonb_build_object(
    'budgetAlerts', true,
    'goalAlerts', true,
    'reportAlerts', true,
    'recurringAlerts', true,
    'rates', jsonb_build_object('KZT', 1, 'USD', 520, 'EUR', 565, 'RUB', 5.6)
  ),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.recurring_payments (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  type       text not null check (type in ('income', 'expense')),
  amount     numeric(14, 2) not null check (amount > 0),
  currency   text not null default 'KZT' check (currency in ('KZT', 'USD', 'EUR', 'RUB')),
  category   text not null,
  comment    text not null default '',
  frequency  text not null default 'monthly' check (frequency in ('monthly', 'weekly')),
  next_date  date not null,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.transactions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  type         text not null check (type in ('income', 'expense')),
  amount       numeric(14, 2) not null check (amount > 0),
  currency     text not null default 'KZT' check (currency in ('KZT', 'USD', 'EUR', 'RUB')),
  amount_base  numeric(14, 2) not null check (amount_base >= 0),
  category     text not null,
  comment      text not null default '',
  date         date not null,
  recurring_id uuid references public.recurring_payments (id) on delete set null,
  created_at   timestamptz not null default now()
);

create table if not exists public.budgets (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  month      text not null check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  amount     numeric(14, 2) not null check (amount >= 0),
  created_at timestamptz not null default now(),
  unique (user_id, month)
);

create table if not exists public.budget_limits (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  month      text not null check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  category   text not null,
  amount     numeric(14, 2) not null check (amount >= 0),
  created_at timestamptz not null default now(),
  unique (user_id, month, category)
);

create table if not exists public.goals (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  title         text not null,
  target_amount numeric(14, 2) not null check (target_amount > 0),
  saved_amount  numeric(14, 2) not null default 0 check (saved_amount >= 0),
  deadline      date not null,
  color         text not null default '#10B981',
  icon          text not null default '🎯',
  created_at    timestamptz not null default now(),
  completed_at  timestamptz
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------

create index if not exists transactions_user_date_idx
  on public.transactions (user_id, date desc);
create index if not exists transactions_user_category_idx
  on public.transactions (user_id, category);
create index if not exists transactions_recurring_idx
  on public.transactions (recurring_id);

create index if not exists budgets_user_month_idx
  on public.budgets (user_id, month);
create index if not exists budget_limits_user_month_idx
  on public.budget_limits (user_id, month);

create index if not exists goals_user_deadline_idx
  on public.goals (user_id, deadline);

create index if not exists recurring_user_next_date_idx
  on public.recurring_payments (user_id, next_date);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.transactions enable row level security;
alter table public.budgets enable row level security;
alter table public.budget_limits enable row level security;
alter table public.goals enable row level security;
alter table public.recurring_payments enable row level security;

-- Profiles: a user may only read/update/insert their own row.
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- Financial data: full CRUD, scoped to the owning user.
do $$
declare
  tbl text;
begin
  foreach tbl in array array['transactions', 'budgets', 'budget_limits', 'goals', 'recurring_payments']
  loop
    execute format('drop policy if exists "%s_all_own" on public.%I', tbl, tbl);
    execute format(
      'create policy "%s_all_own" on public.%I for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)',
      tbl,
      tbl
    );
  end loop;
end;
$$;

-- The anon role never needs direct table access in this app.
revoke all on public.profiles from anon;
revoke all on public.transactions from anon;
revoke all on public.budgets from anon;
revoke all on public.budget_limits from anon;
revoke all on public.goals from anon;
revoke all on public.recurring_payments from anon;

grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.transactions to authenticated;
grant select, insert, update, delete on public.budgets to authenticated;
grant select, insert, update, delete on public.budget_limits to authenticated;
grant select, insert, update, delete on public.goals to authenticated;
grant select, insert, update, delete on public.recurring_payments to authenticated;

-- ---------------------------------------------------------------------------
-- New user → profile row
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name, email)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    coalesce(new.email, '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- updated_at maintenance
-- ---------------------------------------------------------------------------

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Account deletion
-- ---------------------------------------------------------------------------

-- Deleting the auth user cascades to the profile and every financial table.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public;
grant execute on function public.delete_my_account() to authenticated;
