-- Profile TC-13 «Terminar as outras sessões» (ticket #28, brief §8).
-- Signs the person out everywhere except this browser: their other app sessions are revoked
-- and their other Supabase Auth sessions deleted (refresh tokens cascade), so no other device
-- can renew. The current Auth session is the one in the caller's token. Guide: docs/guides/auth.md

create function public.end_other_sessions(p_keep_session uuid)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  current_auth_session uuid := nullif((select auth.jwt()) ->> 'session_id', '')::uuid;
  ended integer;
begin
  if me is null or not private.is_active_user() then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  update public.app_sessions s
  set revoked_at = now(), revoked_reason = 'sign_out'
  where s.profile_id = me
    and s.revoked_at is null
    and s.id is distinct from p_keep_session;
  get diagnostics ended = row_count;

  delete from auth.sessions a
  where a.user_id = me and a.id is distinct from current_auth_session;

  return ended;
end;
$$;

revoke all on function public.end_other_sessions(uuid) from public, anon;
grant execute on function public.end_other_sessions(uuid) to authenticated;
