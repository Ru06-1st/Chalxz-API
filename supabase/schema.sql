-- CHALXZ REST API schema (run in Supabase SQL Editor)
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  email text,
  role text not null default 'user' check(role in ('user','admin')),
  tier text not null default 'free' check(tier in ('free','premium','pro')),
  daily_limit integer not null default 100 check(daily_limit >= 0),
  extra_limit bigint not null default 0 check(extra_limit >= 0),
  tier_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  key_hash text not null unique,
  key_ciphertext text not null,
  label text not null default 'Default API Key',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

create table if not exists public.api_endpoints (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text,
  github_path text,
  required_tier text not null default 'free' check(required_tier in ('free','premium','pro')),
  is_enabled boolean not null default true,
  daily_limit integer,
  cooldown_seconds integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.api_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint_id uuid references public.api_endpoints(id) on delete set null,
  request_date date not null default (now() at time zone 'utc')::date,
  request_count integer not null default 0,
  unique(user_id, endpoint_id, request_date)
);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  tier text not null check(tier in ('premium','pro')),
  status text not null default 'pending' check(status in ('pending','active','expired','cancelled')),
  started_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  reference_id text not null unique,
  gateway_transaction_id text unique,
  type text not null check(type in ('upgrade','limit')),
  tier text check(tier in ('premium','pro')),
  limit_units bigint,
  amount bigint not null check(amount > 0),
  status text not null default 'pending' check(status in ('pending','paid','failed','expired','cancelled')),
  payment_mode text not null default 'auto' check(payment_mode in ('auto','manual')),
  payment_platform text,
  qr_string text,
  qr_image text,
  qr_url text,
  gateway_expired_at timestamptz,
  gateway_response jsonb,
  verified_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.custom_limits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount bigint not null check(amount > 0),
  remaining bigint not null check(remaining >= 0),
  transaction_id uuid references public.transactions(id),
  created_at timestamptz not null default now()
);

create table if not exists public.transaction_fulfillments (
  transaction_id uuid primary key references public.transactions(id) on delete cascade,
  fulfilled_at timestamptz not null default now()
);

create table if not exists public.settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- New users receive a profile. Never allow signup metadata to assign admin role.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles(id,username,email,role,tier,daily_limit)
  values(new.id, coalesce(new.raw_user_meta_data->>'username',split_part(new.email,'@',1)),
         new.email,'user','free',100)
  on conflict(id) do nothing;
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Atomic, idempotent benefit fulfillment. Admin/service role only.
create or replace function public.fulfill_chalxz_transaction(p_transaction_id uuid)
returns void language plpgsql security definer set search_path=public as $$
declare
  t public.transactions%rowtype;
  inserted_id uuid;
begin
  select * into t from public.transactions where id=p_transaction_id for update;
  if not found or t.status <> 'paid' then raise exception 'Transaction not paid'; end if;

  -- The unique transaction_id makes fulfillment idempotent, including webhook retries.
  insert into public.transaction_fulfillments(transaction_id)
  values(t.id)
  on conflict(transaction_id) do nothing
  returning transaction_id into inserted_id;

  if inserted_id is null then return; end if;

  if t.type='upgrade' then
    if t.tier is null then raise exception 'Missing tier'; end if;
    update public.profiles set tier=t.tier,
      daily_limit=case t.tier when 'premium' then 1000 when 'pro' then 3000 else 100 end,
      updated_at=now()
    where id=t.user_id;
    insert into public.subscriptions(user_id,tier,status,started_at,expires_at)
    values(t.user_id,t.tier,'active',now(),now()+interval '30 days');
  elsif t.type='limit' then
    if t.limit_units is null or t.limit_units <= 0 then raise exception 'Missing limit units'; end if;
    insert into public.custom_limits(user_id,amount,remaining,transaction_id)
    values(t.user_id,t.limit_units,t.limit_units,t.id);
  end if;
end; $$;

-- RLS
alter table public.profiles enable row level security;
alter table public.api_keys enable row level security;
alter table public.api_endpoints enable row level security;
alter table public.api_usage enable row level security;
alter table public.subscriptions enable row level security;
alter table public.transactions enable row level security;
alter table public.custom_limits enable row level security;
alter table public.settings enable row level security;
alter table public.transaction_fulfillments enable row level security;

drop policy if exists "profiles read own" on public.profiles;
create policy "profiles read own" on public.profiles for select to authenticated using(auth.uid()=id);
drop policy if exists "usage read own" on public.api_usage;
create policy "usage read own" on public.api_usage for select to authenticated using(auth.uid()=user_id);
drop policy if exists "subscriptions read own" on public.subscriptions;
create policy "subscriptions read own" on public.subscriptions for select to authenticated using(auth.uid()=user_id);
drop policy if exists "transactions read own" on public.transactions;
create policy "transactions read own" on public.transactions for select to authenticated using(auth.uid()=user_id);
drop policy if exists "limits read own" on public.custom_limits;
create policy "limits read own" on public.custom_limits for select to authenticated using(auth.uid()=user_id);
drop policy if exists "enabled endpoints readable" on public.api_endpoints;
create policy "enabled endpoints readable" on public.api_endpoints for select to anon,authenticated using(is_enabled=true);

-- No client-side write policies for privileged tables. Use server routes with service role.
revoke all on public.settings from anon, authenticated;
revoke all on public.transaction_fulfillments from anon, authenticated;
revoke all on public.api_keys from anon, authenticated;
