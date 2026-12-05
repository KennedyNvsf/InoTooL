-- Access schema (ticket #21): profiles, roles, sectors, working areas, sector access, devices,
-- sessions, sign-in attempts and notification preferences. Single tenant (ADR-002): access is
-- by role and per-sector grant, enforced here with RLS (brief §3, §8, §9).
-- Guide: docs/guides/database.md

-- ─────────────────────────────────────────────────────────────────────────────
-- Types and helpers
-- ─────────────────────────────────────────────────────────────────────────────

create type public.app_role as enum ('tecnico', 'team_lead', 'consulta');
create type public.app_locale as enum ('pt', 'en');
create type public.session_revoked_reason as enum ('sign_out', 'timeout', 'not_me', 'deactivated');

-- Helper functions used by policies. Not exposed through the API (only `public` is).
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Tables
-- ─────────────────────────────────────────────────────────────────────────────

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 1 and 120),
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  -- bcrypt (pgcrypto `crypt`), never readable by signed-in users (column privileges below).
  work_id_hash text not null,
  -- Shown to the Team Lead and on first access instead of the full work ID.
  work_id_last4 text not null check (work_id_last4 ~ '^[0-9A-Za-z]{1,4}$'),
  role public.app_role not null default 'tecnico',
  locale public.app_locale not null default 'pt',
  is_active boolean not null default true,
  first_signed_in_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.profiles is 'One row per person; id = auth.users.id. Written by server functions only, except locale.';

-- Sign-in looks people up by email, case-insensitively.
create unique index profiles_email_key on public.profiles (lower(email));
create index profiles_role_active_idx on public.profiles (role) where is_active;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function private.set_updated_at();

create table public.sectors (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(btrim(name)) between 1 and 80),
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.working_areas (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  -- Prefix shown before machine names everywhere outside the tree: "F1 · Lam1".
  short_code text not null unique check (short_code ~ '^[0-9A-Za-z]{1,8}$'),
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.sector_access (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  sector_id uuid not null references public.sectors (id) on delete cascade,
  granted_by uuid references public.profiles (id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (profile_id, sector_id)
);
create index sector_access_sector_id_idx on public.sector_access (sector_id);
create index sector_access_granted_by_idx on public.sector_access (granted_by);

-- A device as seen for one person. The device key is a long-lived random ID in its own cookie
-- and localStorage, separate from the session (brief §8). A shared workshop laptop is used by
-- several people, so the key is unique per profile, not globally.
create table public.app_devices (
  id uuid primary key default gen_random_uuid(),
  device_key uuid not null,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  user_agent text check (char_length(user_agent) <= 512),
  os text check (char_length(os) <= 64),
  is_shared boolean not null default false,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique (profile_id, device_key)
);
create index app_devices_device_key_idx on public.app_devices (device_key);

create table public.app_sessions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  device_id uuid not null references public.app_devices (id) on delete cascade,
  -- Shared devices sign out after 15 minutes without use, checked against last_seen_at.
  is_shared boolean not null default false,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_reason public.session_revoked_reason,
  check ((revoked_at is null) = (revoked_reason is null))
);
create index app_sessions_profile_id_idx on public.app_sessions (profile_id);
create index app_sessions_device_id_idx on public.app_sessions (device_id);
create index app_sessions_open_idx on public.app_sessions (profile_id) where revoked_at is null;

-- Rate limit for sign-in (5 failures per email or IP → 5-minute pause). Purged after 30 days.
create table public.sign_in_attempts (
  id bigint generated always as identity primary key,
  email_normalised text not null,
  ip_hash text not null,
  succeeded boolean not null,
  created_at timestamptz not null default now()
);
create index sign_in_attempts_email_idx on public.sign_in_attempts (email_normalised, created_at desc);
create index sign_in_attempts_ip_idx on public.sign_in_attempts (ip_hash, created_at desc);

create table public.notification_prefs (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  email_enabled boolean not null default true,
  push_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

create trigger notification_prefs_set_updated_at
before update on public.notification_prefs
for each row execute function private.set_updated_at();

-- ─────────────────────────────────────────────────────────────────────────────
-- Policy helpers: security definer so they can read profiles without recursing into its RLS.
-- Each checks the caller's own identity (auth.uid()); none takes another person's id.
-- ─────────────────────────────────────────────────────────────────────────────

create function private.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = (select auth.uid()) and p.is_active;
$$;

create function private.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_active
  );
$$;

create function private.is_team_lead()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select private.current_app_role()) = 'team_lead', false);
$$;

create function private.has_sector_access(target_sector uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.is_active_user())
    and exists (
      select 1
      from public.sector_access sa
      where sa.profile_id = (select auth.uid()) and sa.sector_id = target_sector
    );
$$;

revoke all on function private.current_app_role() from public;
revoke all on function private.is_active_user() from public;
revoke all on function private.is_team_lead() from public;
revoke all on function private.has_sector_access(uuid) from public;
grant execute on function private.current_app_role() to authenticated, service_role;
grant execute on function private.is_active_user() to authenticated, service_role;
grant execute on function private.is_team_lead() to authenticated, service_role;
grant execute on function private.has_sector_access(uuid) to authenticated, service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- Privileges: nothing for anon; signed-in users read through RLS and write almost nothing
-- directly (writes go through server functions: sign-in #22, team #29).
-- ─────────────────────────────────────────────────────────────────────────────

revoke all on public.profiles, public.sectors, public.working_areas, public.sector_access,
  public.app_devices, public.app_sessions, public.sign_in_attempts, public.notification_prefs
from anon, authenticated;

-- Every profile column except the work ID hash.
grant select (id, full_name, email, work_id_last4, role, locale, is_active, first_signed_in_at,
  created_at, updated_at) on public.profiles to authenticated;
-- A person may change only their own language (profile TC-13).
grant update (locale) on public.profiles to authenticated;

grant select on public.sectors, public.working_areas, public.sector_access to authenticated;
grant insert, update, delete on public.sectors, public.working_areas, public.sector_access to authenticated;

grant select on public.app_devices, public.app_sessions to authenticated;

grant select, insert, update on public.notification_prefs to authenticated;

-- sign_in_attempts: no grants; only the service role and security definer functions use it.

-- ─────────────────────────────────────────────────────────────────────────────
-- Row-level security
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.profiles enable row level security;
alter table public.sectors enable row level security;
alter table public.working_areas enable row level security;
alter table public.sector_access enable row level security;
alter table public.app_devices enable row level security;
alter table public.app_sessions enable row level security;
alter table public.sign_in_attempts enable row level security;
alter table public.notification_prefs enable row level security;

-- profiles: an active person reads their own row; an active Team Lead reads everyone.
create policy profiles_select_own on public.profiles
for select to authenticated
using (id = (select auth.uid()) and (select private.is_active_user()));

create policy profiles_select_team_lead on public.profiles
for select to authenticated
using ((select private.is_team_lead()));

create policy profiles_update_own_locale on public.profiles
for update to authenticated
using (id = (select auth.uid()) and (select private.is_active_user()))
with check (id = (select auth.uid()));

-- sectors and working areas: everyone active reads (brief §3); Team Leads manage (M3 screens).
create policy sectors_select_active on public.sectors
for select to authenticated
using ((select private.is_active_user()));

create policy sectors_write_team_lead on public.sectors
for all to authenticated
using ((select private.is_team_lead()))
with check ((select private.is_team_lead()));

create policy working_areas_select_active on public.working_areas
for select to authenticated
using ((select private.is_active_user()));

create policy working_areas_write_team_lead on public.working_areas
for all to authenticated
using ((select private.is_team_lead()))
with check ((select private.is_team_lead()));

-- sector_access: a person sees their own grants; Team Leads see and manage all.
create policy sector_access_select_own on public.sector_access
for select to authenticated
using (profile_id = (select auth.uid()) and (select private.is_active_user()));

create policy sector_access_select_team_lead on public.sector_access
for select to authenticated
using ((select private.is_team_lead()));

create policy sector_access_write_team_lead on public.sector_access
for all to authenticated
using ((select private.is_team_lead()))
with check ((select private.is_team_lead()));

-- devices and sessions: own rows; Team Leads read all (last seen, "Não fui eu" review).
-- Written by the server (service role) only.
create policy app_devices_select_own on public.app_devices
for select to authenticated
using (profile_id = (select auth.uid()) and (select private.is_active_user()));

create policy app_devices_select_team_lead on public.app_devices
for select to authenticated
using ((select private.is_team_lead()));

create policy app_sessions_select_own on public.app_sessions
for select to authenticated
using (profile_id = (select auth.uid()) and (select private.is_active_user()));

create policy app_sessions_select_team_lead on public.app_sessions
for select to authenticated
using ((select private.is_team_lead()));

-- notification preferences: each person their own.
create policy notification_prefs_select_own on public.notification_prefs
for select to authenticated
using (profile_id = (select auth.uid()) and (select private.is_active_user()));

create policy notification_prefs_insert_own on public.notification_prefs
for insert to authenticated
with check (profile_id = (select auth.uid()) and (select private.is_active_user()));

create policy notification_prefs_update_own on public.notification_prefs
for update to authenticated
using (profile_id = (select auth.uid()) and (select private.is_active_user()))
with check (profile_id = (select auth.uid()));

-- sign_in_attempts: RLS on and no policy, so no signed-in user can read or write it.
