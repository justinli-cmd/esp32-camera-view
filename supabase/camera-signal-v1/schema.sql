-- Execute in the SECOND camera's Supabase SQL Editor.
-- Telemetry only: does not change V5 camera state, photos, or motor tables.
create table if not exists public.camera_signal_status (
  device_id text primary key,
  csq smallint not null check (csq between 0 and 31 or csq = 99),
  registered boolean not null,
  measured_at timestamptz not null default now()
);

alter table public.camera_signal_status enable row level security;
-- No anon/authenticated RLS policy: only the Edge Function's service role can access.
revoke all on public.camera_signal_status from anon, authenticated;
