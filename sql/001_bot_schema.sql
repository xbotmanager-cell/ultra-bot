-- VieBet WhatsApp Bot schema. Run in the NEW bot Supabase project SQL Editor.
-- Previous VieBet Supabase project is NOT touched by this file.

create table if not exists public.bot_sessions (
  session_id text not null,
  key        text not null,
  value      jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (session_id, key)
);

create table if not exists public.bot_slips (
  id           bigint generated always as identity primary key,
  booking_code text not null unique,
  target_odds  numeric,
  total_odds   numeric,
  stake        numeric,
  payout       numeric,
  status       text not null default 'open', -- open | won | lost
  image_url    text,
  won_image_url text,
  payload      jsonb,
  created_at   timestamptz not null default now(),
  settled_at   timestamptz
);

create table if not exists public.bot_posts (
  id           bigint generated always as identity primary key,
  kind         text not null, -- slip | won | lost | sticker | message
  booking_code text,
  channel_jid  text,
  caption      text,
  status       text not null default 'sent', -- sent | failed
  error        text,
  created_at   timestamptz not null default now(),
  unique (kind, booking_code)
);

create table if not exists public.bot_settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.bot_logs (
  id         bigint generated always as identity primary key,
  level      text not null default 'info',
  message    text not null,
  meta       jsonb,
  created_at timestamptz not null default now()
);

alter table public.bot_sessions enable row level security;
alter table public.bot_slips    enable row level security;
alter table public.bot_posts    enable row level security;
alter table public.bot_settings enable row level security;
alter table public.bot_logs     enable row level security;

grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
alter default privileges in schema public grant all privileges on tables to service_role;
alter default privileges in schema public grant all privileges on sequences to service_role;
