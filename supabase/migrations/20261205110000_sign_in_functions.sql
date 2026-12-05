-- Sign-in (ticket #22, brief §8, ADR-005): email + work ID, checked here, then the server issues
-- a normal Supabase session. Both functions are callable only with the secret key (service_role).
-- Guide: docs/guides/auth.md

-- ─────────────────────────────────────────────────────────────────────────────
-- verify_sign_in: rate limit, lookup, constant-cost work ID check, attempt log.
-- Returns one row: outcome 'ok' | 'invalid' | 'locked', the profile (ok only) and, when locked,
-- the time the pause lifts. 'invalid' covers unknown email, wrong work ID and deactivated
-- accounts alike, so the answer never says which field is wrong.
-- ─────────────────────────────────────────────────────────────────────────────

create function public.verify_sign_in(p_email text, p_work_id text, p_ip_hash text)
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
  matches boolean;
begin
  if normalised = '' or p_work_id is null or btrim(p_work_id) = '' or coalesce(p_ip_hash, '') = '' then
    return query select 'invalid'::text, null::uuid, null::timestamptz;
    return;
  end if;

  -- A successful sign-in clears the email's earlier failures.
  select max(a.created_at) into last_success
  from public.sign_in_attempts a
  where a.email_normalised = normalised and a.succeeded;

  -- Locked while 5 failures sit inside the window; it lifts 5 minutes after the 5th most recent.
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
    -- Not recorded: retrying while locked doesn't extend the pause.
    return query select 'locked'::text, null::uuid, greatest(email_lock, ip_lock);
    return;
  end if;

  select p.id, p.work_id_hash into found_id, found_hash
  from public.profiles p
  where lower(p.email) = normalised and p.is_active;

  if found_id is null then
    -- Same bcrypt cost as a real check, so timing doesn't reveal unknown emails.
    perform extensions.crypt(p_work_id, extensions.gen_salt('bf', 10));
    matches := false;
  else
    matches := extensions.crypt(btrim(p_work_id), found_hash) = found_hash;
  end if;

  insert into public.sign_in_attempts (email_normalised, ip_hash, succeeded)
  values (normalised, p_ip_hash, matches);

  if matches then
    return query select 'ok'::text, found_id, null::timestamptz;
  else
    return query select 'invalid'::text, null::uuid, null::timestamptz;
  end if;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- open_app_session: after the session is issued, record the device and the session in one
-- transaction. Reports whether the device is new for this person and whether this is their
-- first sign-in ever (the new-device email skips the first sign-in, #25).
-- ─────────────────────────────────────────────────────────────────────────────

create function public.open_app_session(
  p_profile_id uuid,
  p_device_key uuid,
  p_is_shared boolean,
  p_user_agent text,
  p_os text
)
returns table (session_id uuid, device_id uuid, is_new_device boolean, is_first_sign_in boolean)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  existing_device uuid;
  new_device uuid;
  first_seen timestamptz;
  new_session uuid;
begin
  select p.first_signed_in_at into first_seen
  from public.profiles p
  where p.id = p_profile_id and p.is_active
  for update;

  if not found then
    raise exception 'profile % is not active', p_profile_id using errcode = 'P0002';
  end if;

  select d.id into existing_device
  from public.app_devices d
  where d.profile_id = p_profile_id and d.device_key = p_device_key;

  if existing_device is null then
    insert into public.app_devices (device_key, profile_id, user_agent, os, is_shared)
    values (p_device_key, p_profile_id, left(p_user_agent, 512), left(p_os, 64), p_is_shared)
    returning id into new_device;
  else
    update public.app_devices
    set last_seen_at = now(), is_shared = p_is_shared,
        user_agent = left(p_user_agent, 512), os = left(p_os, 64)
    where id = existing_device;
    new_device := existing_device;
  end if;

  insert into public.app_sessions (profile_id, device_id, is_shared)
  values (p_profile_id, new_device, p_is_shared)
  returning id into new_session;

  if first_seen is null then
    update public.profiles set first_signed_in_at = now() where id = p_profile_id;
  end if;

  return query select new_session, new_device, existing_device is null, first_seen is null;
end;
$$;

-- Only the server (secret key) may call them; not exposed to anon or signed-in users.
revoke all on function public.verify_sign_in(text, text, text) from public, anon, authenticated;
revoke all on function public.open_app_session(uuid, uuid, boolean, text, text) from public, anon, authenticated;
grant execute on function public.verify_sign_in(text, text, text) to service_role;
grant execute on function public.open_app_session(uuid, uuid, boolean, text, text) to service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- Retention: sign-in attempts are kept 30 days (brief §9).
-- ─────────────────────────────────────────────────────────────────────────────

create index sign_in_attempts_created_at_idx on public.sign_in_attempts (created_at);

create extension if not exists pg_cron;

select cron.schedule(
  'purge-sign-in-attempts',
  '15 3 * * *', -- daily, 03:15 UTC
  $$delete from public.sign_in_attempts where created_at < now() - interval '30 days'$$
);
