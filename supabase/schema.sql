-- Pipstine PostgreSQL / Supabase Database Schema
-- Covers brokers, account types, platforms, instruments, specifications,
-- commission/margin rules, FX rates, provenance sources, versioning,
-- saved calculations, and automated verification reports.

create extension if not exists "pgcrypto";

create table if not exists public.data_sources (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  authority_type text not null check (authority_type in ('broker_portal', 'reference_template', 'fx_feed', 'manual_operator')),
  url text,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.brokers (
  id text primary key,
  name text not null,
  website text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.platforms (
  id text primary key,
  name text not null,
  short_name text not null,
  vendor text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.account_types (
  id text primary key,
  broker_id text not null references public.brokers(id) on delete cascade,
  name text not null,
  is_cent_account boolean not null default false,
  default_account_currency text not null,
  supported_account_currencies text[] not null,
  supported_platforms text[] not null,
  execution_type text not null,
  commission_model_summary text not null,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.instruments (
  id text primary key,
  symbol text not null,
  display_name text not null,
  asset_class text not null check (asset_class in ('forex', 'metals', 'indices', 'commodities')),
  base_currency text not null,
  quote_currency text not null,
  price_decimals integer not null check (price_decimals >= 0),
  pip_size numeric(18, 10),
  point_size numeric(18, 10) not null,
  primary_distance_unit text not null check (primary_distance_unit in ('pip', 'point', 'tick')),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.specification_versions (
  id uuid primary key default gen_random_uuid(),
  version_tag text not null unique,
  data_source_id uuid references public.data_sources(id) on delete set null,
  release_notes text,
  published_at timestamptz not null default now()
);

create table if not exists public.commission_rules (
  id uuid primary key default gen_random_uuid(),
  mode text not null check (mode in ('none', 'per_lot_round_turn', 'per_lot_per_side', 'percentage_notional')),
  amount numeric(18, 8) not null default 0,
  currency text not null default 'USD',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.margin_rules (
  id uuid primary key default gen_random_uuid(),
  mode text not null check (mode in ('leverage_capped', 'fixed_percentage')),
  max_leverage integer not null check (max_leverage >= 1),
  fixed_margin_percent numeric(10, 6),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.instrument_specs (
  id text primary key,
  broker_id text not null references public.brokers(id) on delete cascade,
  account_type_id text not null references public.account_types(id) on delete cascade,
  instrument_id text not null references public.instruments(id) on delete cascade,
  status text not null check (status in ('verified', 'pending_verification', 'outdated', 'unsupported')),
  platform_symbols jsonb not null default '{}'::jsonb,
  contract_size numeric(24, 8),
  tick_size numeric(18, 10),
  tick_value_override_quote numeric(18, 10),
  min_volume numeric(18, 6),
  max_volume numeric(18, 6),
  volume_step numeric(18, 6),
  volume_precision integer not null default 2,
  default_spread_ticks numeric(18, 4),
  commission_rule_id uuid references public.commission_rules(id) on delete set null,
  margin_rule_id uuid references public.margin_rules(id) on delete set null,
  data_source_id uuid references public.data_sources(id) on delete set null,
  specification_version_id uuid references public.specification_versions(id) on delete set null,
  last_checked_at timestamptz not null default now(),
  verification_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (broker_id, account_type_id, instrument_id)
);

create table if not exists public.currency_rates (
  id uuid primary key default gen_random_uuid(),
  from_currency text not null,
  to_currency text not null,
  rate numeric(24, 10) not null check (rate > 0),
  provider text not null,
  source_mode text not null check (source_mode in ('identity', 'derived_from_entry', 'manual', 'delayed_api', 'live_api')),
  observed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_currency_rates_pair_observed
  on public.currency_rates (from_currency, to_currency, observed_at desc);

create table if not exists public.calculation_records (
  id uuid primary key default gen_random_uuid(),
  broker_id text not null references public.brokers(id),
  account_type_id text not null references public.account_types(id),
  platform_id text not null references public.platforms(id),
  instrument_id text not null references public.instruments(id),
  direction text not null check (direction in ('long', 'short')),
  input_payload jsonb not null,
  result_payload jsonb not null,
  recommended_lots numeric(18, 6),
  final_estimated_loss numeric(24, 6),
  account_currency text not null,
  spec_version text not null,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_calculation_records_created
  on public.calculation_records (created_at desc);

create table if not exists public.verification_tests (
  id uuid primary key default gen_random_uuid(),
  test_code text not null,
  category text not null,
  test_name text not null,
  expected_summary text not null,
  actual_summary text not null,
  passed boolean not null,
  specification_version text not null,
  engine_version text not null,
  details text,
  executed_at timestamptz not null default now()
);

create index if not exists idx_verification_tests_executed
  on public.verification_tests (executed_at desc);

-- Row-Level Security baseline (enable RLS and restrict anonymous direct access;
-- server-side service role or authenticated policies control writes).
alter table public.calculation_records enable row level security;
alter table public.instrument_specs enable row level security;
alter table public.verification_tests enable row level security;
