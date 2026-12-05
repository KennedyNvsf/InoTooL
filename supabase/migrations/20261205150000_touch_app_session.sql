-- Shared-device sign-out (ticket #26, brief §8, ADR-005).
-- A session started without «Manter sessão iniciada» is shared: it ends after 15 minutes
-- without use. The browser signs out on time; this function is the server's check, called by
-- proxy.ts on every request and by the browser's activity heartbeat. Guide: docs/guides/auth.md

create function public.touch_app_session(
  p_session_id uuid,
  p_idle interval default interval '15 minutes'
)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  session_row public.app_sessions%rowtype;
  -- Clamped so a caller can shorten it (e2e) but never stretch a shared session past 15 minutes.
  idle interval := least(greatest(coalesce(p_idle, interval '15 minutes'), interval '10 seconds'), interval '15 minutes');
begin
  -- Only the person's own session, through their own sign-in.
  select * into session_row
  from public.app_sessions s
  where s.id = p_session_id and s.profile_id = (select auth.uid())
  for update;

  if not found then
    return 'unknown';
  end if;
  if session_row.revoked_at is not null then
    return 'revoked';
  end if;

  if session_row.is_shared and session_row.last_seen_at < now() - idle then
    update public.app_sessions
    set revoked_at = now(), revoked_reason = 'timeout'
    where id = session_row.id;
    return 'expired';
  end if;

  -- At most one write every 30 seconds per session (a quarter of a shortened window).
  if session_row.last_seen_at < now() - least(interval '30 seconds', idle / 4) then
    update public.app_sessions set last_seen_at = now() where id = session_row.id;
  end if;
  return 'active';
end;
$$;

revoke all on function public.touch_app_session(uuid, interval) from public, anon;
grant execute on function public.touch_app_session(uuid, interval) to authenticated, service_role;
