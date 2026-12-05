-- Shared-device sign-out (ticket #26): touch_app_session states, idle expiry, ownership.
begin;

create extension if not exists pgtap with schema extensions;

select plan(12);

insert into auth.users (id, email, aud, role) values
  ('66666666-0000-4000-8000-00000000000a', 'ts_a@example.test', 'authenticated', 'authenticated'),
  ('66666666-0000-4000-8000-00000000000b', 'ts_b@example.test', 'authenticated', 'authenticated');

insert into public.profiles (id, full_name, email, work_id_hash, work_id_last4, role) values
  ('66666666-0000-4000-8000-00000000000a', 'Técnico A', 'ts_a@example.test', 'x', '1', 'tecnico'),
  ('66666666-0000-4000-8000-00000000000b', 'Técnico B', 'ts_b@example.test', 'x', '2', 'tecnico');

create temp table s (name text primary key, id uuid);
grant select on s to authenticated;
insert into s select 'shared', session_id from public.open_app_session('66666666-0000-4000-8000-00000000000a', '66666666-1111-4000-8000-000000000001', true, 'ua', 'Windows');
insert into s select 'personal', session_id from public.open_app_session('66666666-0000-4000-8000-00000000000a', '66666666-1111-4000-8000-000000000002', false, 'ua', 'iPhone');
insert into s select 'other', session_id from public.open_app_session('66666666-0000-4000-8000-00000000000b', '66666666-1111-4000-8000-000000000003', true, 'ua', 'Windows');

create function pg_temp.act_as(person uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end;
$$;

select ok(not has_function_privilege('anon', 'public.touch_app_session(uuid, interval)', 'execute'),
  'anon cannot touch sessions');

select pg_temp.act_as('66666666-0000-4000-8000-00000000000a');

select is(public.touch_app_session((select id from s where name = 'shared')), 'active', 'a fresh shared session is active');
select is(public.touch_app_session((select id from s where name = 'other')), 'unknown', 'someone else''s session reads as unknown');
select is(public.touch_app_session(gen_random_uuid()), 'unknown', 'an unknown session reads as unknown');

-- 16 minutes without use.
reset role;
update public.app_sessions set last_seen_at = now() - interval '16 minutes' where id in (select id from s);
select pg_temp.act_as('66666666-0000-4000-8000-00000000000a');

select is(public.touch_app_session((select id from s where name = 'shared')), 'expired', 'a shared session idle 16 minutes expires');
select is(public.touch_app_session((select id from s where name = 'shared')), 'revoked', 'and stays ended');
select is(public.touch_app_session((select id from s where name = 'personal')), 'active', 'a personal session never expires for idleness');

reset role;
select is((select revoked_reason::text from public.app_sessions where id = (select id from s where name = 'shared')), 'timeout',
  'the expired session is revoked with reason timeout');
select cmp_ok((select last_seen_at from public.app_sessions where id = (select id from s where name = 'personal')), '>', now() - interval '1 minute',
  'touching an active session records the use');
select is((select revoked_at from public.app_sessions where id = (select id from s where name = 'other')), null,
  'another person''s idle session is untouched by A''s calls');

-- The idle window can be shortened (e2e) but never stretched past 15 minutes.
update public.app_sessions set last_seen_at = now() - interval '20 seconds', revoked_at = null, revoked_reason = null
where id = (select id from s where name = 'shared');
select pg_temp.act_as('66666666-0000-4000-8000-00000000000a');
select is(public.touch_app_session((select id from s where name = 'shared'), interval '15 seconds'), 'expired',
  'a shortened window applies');
reset role;
update public.app_sessions set last_seen_at = now() - interval '16 minutes', revoked_at = null, revoked_reason = null
where id = (select id from s where name = 'shared');
select pg_temp.act_as('66666666-0000-4000-8000-00000000000a');
select is(public.touch_app_session((select id from s where name = 'shared'), interval '2 hours'), 'expired',
  'a longer window is clamped to 15 minutes');

select * from finish();
rollback;
