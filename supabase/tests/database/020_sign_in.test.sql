-- Sign-in functions (ticket #22, brief §8): outcomes, rate limit, session recording, access.
-- Runs as the test superuser, standing in for the server's secret key (service_role).
-- now() is fixed inside the transaction, so attempts inserted here share one timestamp.
begin;

create extension if not exists pgtap with schema extensions;

select plan(28);

-- ─── Fixtures ────────────────────────────────────────────────────────────────
insert into auth.users (id, email, aud, role) values
  ('55555555-0000-4000-8000-000000000001', 'sign.in@example.test', 'authenticated', 'authenticated'),
  ('55555555-0000-4000-8000-000000000002', 'gone@example.test', 'authenticated', 'authenticated');

insert into public.profiles (id, full_name, email, work_id_hash, work_id_last4, role, is_active) values
  ('55555555-0000-4000-8000-000000000001', 'Sign In', 'Sign.In@Example.test',
    extensions.crypt('7001', extensions.gen_salt('bf', 4)), '7001', 'tecnico', true),
  ('55555555-0000-4000-8000-000000000002', 'Gone', 'gone@example.test',
    extensions.crypt('7002', extensions.gen_salt('bf', 4)), '7002', 'tecnico', false);

-- ─── Access ──────────────────────────────────────────────────────────────────
select ok(not has_function_privilege('authenticated', 'public.verify_sign_in(text, text, text)', 'execute'),
  'signed-in users cannot call verify_sign_in');
select ok(not has_function_privilege('anon', 'public.verify_sign_in(text, text, text)', 'execute'),
  'anon cannot call verify_sign_in');
select ok(has_function_privilege('service_role', 'public.verify_sign_in(text, text, text)', 'execute'),
  'the server (service_role) can call verify_sign_in');
select ok(not has_function_privilege('authenticated', 'public.open_app_session(uuid, uuid, boolean, text, text)', 'execute'),
  'signed-in users cannot call open_app_session');
select ok(not has_function_privilege('anon', 'public.open_app_session(uuid, uuid, boolean, text, text)', 'execute'),
  'anon cannot call open_app_session');

-- ─── Outcomes ────────────────────────────────────────────────────────────────
select results_eq(
  $$select outcome, profile_id from public.verify_sign_in('  SIGN.IN@example.TEST ', '7001', 'ip-a')$$,
  $$values ('ok'::text, '55555555-0000-4000-8000-000000000001'::uuid)$$,
  'correct email (any case, spaces trimmed) and work ID → ok with the profile');
select is((select outcome from public.verify_sign_in('sign.in@example.test', '9999', 'ip-a')), 'invalid',
  'wrong work ID → invalid');
select is((select outcome from public.verify_sign_in('nobody@example.test', '7001', 'ip-a')), 'invalid',
  'unknown email → the same invalid');
select is((select outcome from public.verify_sign_in('gone@example.test', '7002', 'ip-a')), 'deactivated',
  'deactivated account with the right email and work ID → deactivated (its own message, Figma 166:159)');
select is((select outcome from public.verify_sign_in('gone@example.test', '0000', 'ip-a')), 'invalid',
  'deactivated account with a wrong work ID → the neutral invalid, revealing nothing');
select is((select profile_id from public.verify_sign_in('sign.in@example.test', '9999', 'ip-a')), null,
  'a failure never returns a profile');
select is((select outcome from public.verify_sign_in('', '7001', 'ip-a')), 'invalid', 'empty email → invalid');
select is(
  (select count(*)::int from public.sign_in_attempts where email_normalised = 'sign.in@example.test'),
  3, 'each checked attempt is recorded (1 success, 2 failures)');

-- ─── Lockout by email ────────────────────────────────────────────────────────
do $$ begin perform public.verify_sign_in('lock.email@example.test', 'x', 'ip-' || n) from generate_series(1, 5) n; end $$;
select is((select outcome from public.verify_sign_in('lock.email@example.test', 'x', 'ip-other')), 'locked',
  '5 failures for an email within 5 minutes → locked, from any IP');
select ok(
  (select retry_after from public.verify_sign_in('lock.email@example.test', 'x', 'ip-other'))
    = now() + interval '5 minutes',
  'the pause lifts 5 minutes after the 5th failure');
select is(
  (select count(*)::int from public.sign_in_attempts where email_normalised = 'lock.email@example.test'),
  5, 'attempts while locked are not recorded, so retrying does not extend the pause');

-- ─── Lockout by IP ───────────────────────────────────────────────────────────
do $$ begin perform public.verify_sign_in('ip' || n || '@example.test', 'x', 'ip-busy') from generate_series(1, 5) n; end $$;
select is((select outcome from public.verify_sign_in('sign.in@example.test', '7001', 'ip-busy')), 'locked',
  '5 failures from one IP → that IP is locked, even with a correct pair');

-- ─── Window and reset ────────────────────────────────────────────────────────
insert into public.sign_in_attempts (email_normalised, ip_hash, succeeded, created_at)
select 'old@example.test', 'ip-old-' || n, false, now() - interval '6 minutes' from generate_series(1, 5) n;
select is((select outcome from public.verify_sign_in('old@example.test', 'x', 'ip-fresh')), 'invalid',
  'failures older than 5 minutes no longer count');

insert into public.sign_in_attempts (email_normalised, ip_hash, succeeded, created_at)
select 'reset@example.test', 'ip-r-' || n, false, now() - interval '3 minutes' from generate_series(1, 5) n;
insert into public.sign_in_attempts (email_normalised, ip_hash, succeeded, created_at)
values ('reset@example.test', 'ip-r-ok', true, now() - interval '1 minute');
select is((select outcome from public.verify_sign_in('reset@example.test', 'x', 'ip-fresh-2')), 'invalid',
  'a successful sign-in clears the failures before it');

-- ─── open_app_session ────────────────────────────────────────────────────────
create temp table s1 as
select * from public.open_app_session('55555555-0000-4000-8000-000000000001',
  '66666666-0000-4000-8000-000000000001', false, 'Mozilla/5.0 (iPhone)', 'iOS');
select ok((select is_new_device and is_first_sign_in from s1), 'first sign-in on a first device');
select isnt((select first_signed_in_at from public.profiles where id = '55555555-0000-4000-8000-000000000001'), null,
  'first_signed_in_at is set');

create temp table s2 as
select * from public.open_app_session('55555555-0000-4000-8000-000000000001',
  '66666666-0000-4000-8000-000000000001', true, 'Mozilla/5.0 (iPhone)', 'iOS');
select ok((select not is_new_device and not is_first_sign_in from s2), 'same device again: known, not first');
select is((select device_id from s2), (select device_id from s1), 'the same device row is reused');
select isnt((select session_id from s2), (select session_id from s1), 'each sign-in gets its own session');
select ok((select is_shared from public.app_devices where id = (select device_id from s2)),
  'the device takes the latest shared/personal choice');

create temp table s3 as
select * from public.open_app_session('55555555-0000-4000-8000-000000000001',
  '66666666-0000-4000-8000-000000000002', false, 'Mozilla/5.0 (Windows NT 10.0)', 'Windows');
select ok((select is_new_device and not is_first_sign_in from s3), 'a new device after the first sign-in → new device');

select throws_ok(
  $$select * from public.open_app_session('55555555-0000-4000-8000-000000000002',
    '66666666-0000-4000-8000-000000000003', false, 'x', 'x')$$,
  'P0002', null, 'no session for a deactivated profile');

-- ─── Retention ───────────────────────────────────────────────────────────────
select is((select count(*)::int from cron.job where jobname = 'purge-sign-in-attempts'), 1,
  'a daily job purges sign-in attempts older than 30 days');

select * from finish();

rollback;
