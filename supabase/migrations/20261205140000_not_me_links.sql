-- New-device email and «Não fui eu» (ticket #25, brief §8, ADR-005).
-- A sign-in from a device not seen for that person (not their very first sign-in) creates a
-- single-use link and queues N-04. Opening the link and confirming revokes every session of
-- that person, signs them out of Supabase Auth everywhere and queues N-06 to the Team Lead(s).
-- The link id is HMAC-signed by the server (NAO_FUI_EU_TOKEN_SECRET), so it can't be forged;
-- this table makes it single-use and expiring. Guide: docs/guides/auth.md

create table public.not_me_links (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.app_sessions (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  -- Shown in N-06 («Chrome em Windows»); the OS is on the device row.
  browser text not null check (char_length(browser) <= 64),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  check (expires_at > created_at)
);
comment on table public.not_me_links is
  '«Não fui eu» links: one per new-device sign-in, single use, expiring. Server functions only.';

create index not_me_links_profile_id_idx on public.not_me_links (profile_id);
create index not_me_links_session_id_idx on public.not_me_links (session_id);

-- Nobody signed in reads or writes it: the token is a capability.
revoke all on public.not_me_links from anon, authenticated;
alter table public.not_me_links enable row level security;

-- ─────────────────────────────────────────────────────────────────────────────
-- create_not_me_link: after a new-device sign-in, the link for its N-04 email.
-- ─────────────────────────────────────────────────────────────────────────────

create function public.create_not_me_link(
  p_session_id uuid,
  p_browser text,
  p_ttl interval default interval '7 days'
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  link_id uuid;
begin
  insert into public.not_me_links (session_id, profile_id, browser, expires_at)
  select s.id, s.profile_id, left(coalesce(p_browser, ''), 64), now() + p_ttl
  from public.app_sessions s
  where s.id = p_session_id
  returning id into link_id;

  if link_id is null then
    raise exception 'session % not found', p_session_id using errcode = 'P0002';
  end if;

  return link_id;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- use_not_me_link: in one transaction, spend the link, revoke every app session of the
-- person, delete their Supabase Auth sessions (refresh tokens go with them, so no device can
-- renew), and queue N-06 to each active Team Lead other than the person.
-- Outcomes: ok | used | expired | invalid. Only `ok` changes anything.
-- ─────────────────────────────────────────────────────────────────────────────

create function public.use_not_me_link(p_link_id uuid)
returns table (outcome text, profile_id uuid, team_lead_name text, revoked_sessions integer)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  link public.not_me_links%rowtype;
  person public.profiles%rowtype;
  session_row public.app_sessions%rowtype;
  device_row public.app_devices%rowtype;
  revoked integer;
  lead record;
  first_lead text;
begin
  select * into link from public.not_me_links l where l.id = p_link_id for update;

  if not found then
    return query select 'invalid'::text, null::uuid, null::text, 0;
    return;
  end if;
  if link.used_at is not null then
    return query select 'used'::text, link.profile_id, null::text, 0;
    return;
  end if;
  if link.expires_at <= now() then
    return query select 'expired'::text, link.profile_id, null::text, 0;
    return;
  end if;

  update public.not_me_links set used_at = now() where id = link.id;

  update public.app_sessions s
  set revoked_at = now(), revoked_reason = 'not_me'
  where s.profile_id = link.profile_id and s.revoked_at is null;
  get diagnostics revoked = row_count;

  -- Global sign-out: auth.refresh_tokens cascade from auth.sessions.
  delete from auth.sessions a where a.user_id = link.profile_id;

  select * into person from public.profiles p where p.id = link.profile_id;
  select * into session_row from public.app_sessions s where s.id = link.session_id;
  select * into device_row from public.app_devices d where d.id = session_row.device_id;

  for lead in
    select p.id, p.full_name
    from public.profiles p
    where p.role = 'team_lead' and p.is_active and p.id <> link.profile_id
    order by p.full_name
  loop
    first_lead := coalesce(first_lead, lead.full_name);
    perform public.enqueue_notification(
      'unrecognised_sign_in',
      'unrecognised_sign_in:' || link.id::text,
      lead.id,
      'email',
      jsonb_build_object(
        'personName', person.full_name,
        'workIdLast4', person.work_id_last4,
        'signedInAt', to_jsonb(session_row.created_at),
        'browser', link.browser,
        'os', coalesce(device_row.os, ''),
        'isShared', session_row.is_shared,
        -- Logs store app_session_id from M4; until then there are none to review.
        'logsToReview', 0
      )
    );
  end loop;

  return query select 'ok'::text, link.profile_id, first_lead, revoked;
end;
$$;

revoke all on function public.create_not_me_link(uuid, text, interval) from public, anon, authenticated;
revoke all on function public.use_not_me_link(uuid) from public, anon, authenticated;
grant execute on function public.create_not_me_link(uuid, text, interval) to service_role;
grant execute on function public.use_not_me_link(uuid) to service_role;
