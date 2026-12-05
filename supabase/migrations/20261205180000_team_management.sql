-- Team TL-03 and deactivation TL-13 (ticket #29, brief §3).
-- Only an active Team Lead manages the team. Every write here checks that in the database, so
-- the UI never decides permissions alone. Sector access already has a Team Lead write policy.
-- Guide: docs/guides/team.md

-- «Adicionado por N. Silva · 02/10/2026» in the person panel.
alter table public.profiles add column created_by uuid references public.profiles (id) on delete set null;
grant select (created_by) on public.profiles to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- team_create_profile: the profile for a sign-in user the server has just created. Same rules
-- as create_profile (work ID hashed, last 4 kept), plus who added the person. The person still
-- does first access (AC-05/AC-06) on their first sign-in.
-- ─────────────────────────────────────────────────────────────────────────────

create function public.team_create_profile(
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
begin
  if not private.is_team_lead() then
    raise exception 'only an active Team Lead can add people' using errcode = '42501';
  end if;

  perform public.create_profile(p_id, p_full_name, p_email, p_work_id, p_role);
  update public.profiles set created_by = (select auth.uid()) where id = p_id;
  return p_id;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- team_update_person: name and role. A Team Lead can't change their own role, so the team
-- always keeps the Team Lead who is editing it.
-- ─────────────────────────────────────────────────────────────────────────────

create function public.team_update_person(
  p_id uuid,
  p_full_name text,
  p_role public.app_role
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not private.is_team_lead() then
    raise exception 'only an active Team Lead can edit people' using errcode = '42501';
  end if;
  if p_id = (select auth.uid()) and p_role <> 'team_lead' then
    raise exception 'a Team Lead cannot change their own role' using errcode = '22023';
  end if;

  update public.profiles
  set full_name = btrim(p_full_name), role = p_role
  where id = p_id;

  if not found then
    raise exception 'person % not found', p_id using errcode = 'P0002';
  end if;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- team_set_active (TL-13): deactivating signs the person out everywhere at once (app sessions
-- revoked 'deactivated', Auth sessions deleted with their refresh tokens) and verify_sign_in
-- refuses them from then on. Reactivating lets them sign in again. Logs keep their name.
-- ─────────────────────────────────────────────────────────────────────────────

create function public.team_set_active(p_id uuid, p_active boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not private.is_team_lead() then
    raise exception 'only an active Team Lead can change access' using errcode = '42501';
  end if;
  if p_id = (select auth.uid()) then
    raise exception 'a Team Lead cannot deactivate themselves' using errcode = '22023';
  end if;

  update public.profiles set is_active = p_active where id = p_id;
  if not found then
    raise exception 'person % not found', p_id using errcode = 'P0002';
  end if;

  if not p_active then
    update public.app_sessions
    set revoked_at = now(), revoked_reason = 'deactivated'
    where profile_id = p_id and revoked_at is null;

    delete from auth.sessions where user_id = p_id;
  end if;
end;
$$;

revoke all on function public.team_create_profile(uuid, text, text, text, public.app_role) from public, anon;
revoke all on function public.team_update_person(uuid, text, public.app_role) from public, anon;
revoke all on function public.team_set_active(uuid, boolean) from public, anon;
grant execute on function public.team_create_profile(uuid, text, text, text, public.app_role) to authenticated;
grant execute on function public.team_update_person(uuid, text, public.app_role) to authenticated;
grant execute on function public.team_set_active(uuid, boolean) to authenticated;
