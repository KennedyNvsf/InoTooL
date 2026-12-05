-- First access AC-05 / AC-06 (ticket #27, brief §8).
-- `first_signed_in_at` is set at sign-in (it decides the new-device email), so finishing the two
-- first-access steps is recorded separately in `onboarded_at`. Until it is set, the app shows
-- first access instead of the shell. Guide: docs/guides/auth.md

alter table public.profiles add column onboarded_at timestamptz;
comment on column public.profiles.onboarded_at is
  'When the person finished first access (AC-05/AC-06). Null: first access is shown.';

grant select (onboarded_at) on public.profiles to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- complete_first_access: saves the email alerts choice and marks first access done, for the
-- signed-in person only. Running it again changes the preference but keeps the first date.
-- ─────────────────────────────────────────────────────────────────────────────

create function public.complete_first_access(p_email_enabled boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null or not private.is_active_user() then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  insert into public.notification_prefs (profile_id, email_enabled)
  values (me, coalesce(p_email_enabled, true))
  on conflict (profile_id) do update set email_enabled = excluded.email_enabled;

  update public.profiles
  set onboarded_at = coalesce(onboarded_at, now())
  where id = me;
end;
$$;

revoke all on function public.complete_first_access(boolean) from public, anon;
grant execute on function public.complete_first_access(boolean) to authenticated;
