-- Sign-in screens (ticket #23).
-- 1. verify_sign_in gains a 'deactivated' outcome: Figma's sign-in errors (166:159) show «Esta
--    conta foi desativada. Fale com o seu Team Lead.», but only when the email AND work ID are
--    both right. Every other failure stays the same neutral 'invalid'.
-- 2. create_profile: creates a person's profile with a bcrypt work ID. Used by the bootstrap
--    script for the first Team Lead (scripts/create-person.ts) and later by Team (#29).
-- Guide: docs/guides/auth.md

create or replace function public.verify_sign_in(p_email text, p_work_id text, p_ip_hash text)
returns table (outcome text, profile_id uuid, retry_after timestamptz)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  max_failures constant integer := 5;
  pause constant interval := interval '5 minutes';
  normalised text := lower(btrim(p_email));
  last_success timestamptz;
  email_lock timestamptz;
  ip_lock timestamptz;
  found_id uuid;
  found_hash text;
  found_active boolean;
  matches boolean;
begin
  if normalised = '' or p_work_id is null or btrim(p_work_id) = '' or coalesce(p_ip_hash, '') = '' then
    return query select 'invalid'::text, null::uuid, null::timestamptz;
    return;
  end if;

  select max(a.created_at) into last_success
  from public.sign_in_attempts a
  where a.email_normalised = normalised and a.succeeded;

  select f.created_at + pause into email_lock
  from (
    select a.created_at
    from public.sign_in_attempts a
    where a.email_normalised = normalised
      and not a.succeeded
      and a.created_at > greatest(now() - pause, coalesce(last_success, '-infinity'))
    order by a.created_at desc
    offset max_failures - 1 limit 1
  ) f;

  select f.created_at + pause into ip_lock
  from (
    select a.created_at
    from public.sign_in_attempts a
    where a.ip_hash = p_ip_hash and not a.succeeded and a.created_at > now() - pause
    order by a.created_at desc
    offset max_failures - 1 limit 1
  ) f;

  if email_lock is not null or ip_lock is not null then
    return query select 'locked'::text, null::uuid, greatest(email_lock, ip_lock);
    return;
  end if;

  -- Active or not: a deactivated person with the right pair gets their own message.
  select p.id, p.work_id_hash, p.is_active into found_id, found_hash, found_active
  from public.profiles p
  where lower(p.email) = normalised;

  if found_id is null then
    -- Same bcrypt cost as a real check, so timing doesn't reveal unknown emails.
    perform extensions.crypt(p_work_id, extensions.gen_salt('bf', 10));
    matches := false;
  else
    matches := extensions.crypt(btrim(p_work_id), found_hash) = found_hash;
  end if;

  -- A deactivated account never counts as a successful sign-in.
  insert into public.sign_in_attempts (email_normalised, ip_hash, succeeded)
  values (normalised, p_ip_hash, matches and found_active);

  if matches and found_active then
    return query select 'ok'::text, found_id, null::timestamptz;
  elsif matches then
    return query select 'deactivated'::text, null::uuid, null::timestamptz;
  else
    return query select 'invalid'::text, null::uuid, null::timestamptz;
  end if;
end;
$$;

-- Privileges carry over with CREATE OR REPLACE; restated so the intent is visible here.
revoke all on function public.verify_sign_in(text, text, text) from public, anon, authenticated;
grant execute on function public.verify_sign_in(text, text, text) to service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- create_profile: profile + notification preferences for an existing auth user. The work ID is
-- hashed here (bcrypt) so the plain value never needs to be stored or logged anywhere else.
-- ─────────────────────────────────────────────────────────────────────────────

create function public.create_profile(
  p_id uuid,
  p_full_name text,
  p_email text,
  p_work_id text,
  p_role public.app_role
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  trimmed_work_id text := btrim(p_work_id);
begin
  if trimmed_work_id is null or trimmed_work_id !~ '^[0-9A-Za-z-]{1,32}$' then
    raise exception 'work ID must be 1–32 letters, digits or hyphens' using errcode = '22023';
  end if;

  insert into public.profiles (id, full_name, email, work_id_hash, work_id_last4, role)
  values (
    p_id,
    btrim(p_full_name),
    lower(btrim(p_email)),
    extensions.crypt(trimmed_work_id, extensions.gen_salt('bf', 10)),
    right(regexp_replace(trimmed_work_id, '[^0-9A-Za-z]', '', 'g'), 4),
    p_role
  );

  insert into public.notification_prefs (profile_id) values (p_id);

  return p_id;
end;
$$;

revoke all on function public.create_profile(uuid, text, text, text, public.app_role)
  from public, anon, authenticated;
grant execute on function public.create_profile(uuid, text, text, text, public.app_role) to service_role;
