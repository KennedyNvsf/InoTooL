-- Access schema RLS (ticket #21, brief §3): every policy per role and sector.
-- Fixtures are created here and rolled back. The database may also hold seed.sql rows (CI
-- applies the seed), so counts are scoped to the fixture rows: ids starting 11111111/22222222/
-- 33333333/44444444.
begin;

create extension if not exists pgtap with schema extensions;

select plan(46);

-- ─── Fixtures ────────────────────────────────────────────────────────────────
-- t_a: técnico with access to sector S1 · t_b: técnico without access · tl: Team Lead
-- co: Consulta · off: deactivated técnico (had access to S1)

insert into auth.users (id, email, aud, role)
values
  ('11111111-0000-4000-8000-00000000000a', 't_a@example.test', 'authenticated', 'authenticated'),
  ('11111111-0000-4000-8000-00000000000b', 't_b@example.test', 'authenticated', 'authenticated'),
  ('11111111-0000-4000-8000-0000000000aa', 'tl@example.test', 'authenticated', 'authenticated'),
  ('11111111-0000-4000-8000-0000000000c0', 'co@example.test', 'authenticated', 'authenticated'),
  ('11111111-0000-4000-8000-0000000000ff', 'off@example.test', 'authenticated', 'authenticated');

insert into public.profiles (id, full_name, email, work_id_hash, work_id_last4, role, is_active)
values
  ('11111111-0000-4000-8000-00000000000a', 'Técnico A', 't_a@example.test', extensions.crypt('1', extensions.gen_salt('bf', 4)), '1', 'tecnico', true),
  ('11111111-0000-4000-8000-00000000000b', 'Técnico B', 't_b@example.test', extensions.crypt('2', extensions.gen_salt('bf', 4)), '2', 'tecnico', true),
  ('11111111-0000-4000-8000-0000000000aa', 'Team Lead', 'tl@example.test', extensions.crypt('3', extensions.gen_salt('bf', 4)), '3', 'team_lead', true),
  ('11111111-0000-4000-8000-0000000000c0', 'Consulta', 'co@example.test', extensions.crypt('4', extensions.gen_salt('bf', 4)), '4', 'consulta', true),
  ('11111111-0000-4000-8000-0000000000ff', 'Inactive', 'off@example.test', extensions.crypt('5', extensions.gen_salt('bf', 4)), '5', 'tecnico', false);

insert into public.sectors (id, name) values
  ('22222222-0000-4000-8000-000000000001', 'S1'),
  ('22222222-0000-4000-8000-000000000002', 'S2');
insert into public.working_areas (id, name, short_code) values
  ('33333333-0000-4000-8000-000000000001', 'Área 1', 'A1');

insert into public.sector_access (profile_id, sector_id) values
  ('11111111-0000-4000-8000-00000000000a', '22222222-0000-4000-8000-000000000001'),
  ('11111111-0000-4000-8000-0000000000ff', '22222222-0000-4000-8000-000000000001');

insert into public.app_devices (id, device_key, profile_id) values
  ('44444444-0000-4000-8000-00000000000a', gen_random_uuid(), '11111111-0000-4000-8000-00000000000a'),
  ('44444444-0000-4000-8000-00000000000b', gen_random_uuid(), '11111111-0000-4000-8000-00000000000b');
insert into public.app_sessions (profile_id, device_id) values
  ('11111111-0000-4000-8000-00000000000a', '44444444-0000-4000-8000-00000000000a'),
  ('11111111-0000-4000-8000-00000000000b', '44444444-0000-4000-8000-00000000000b');

insert into public.notification_prefs (profile_id) values
  ('11111111-0000-4000-8000-00000000000a'),
  ('11111111-0000-4000-8000-00000000000b');

insert into public.sign_in_attempts (email_normalised, ip_hash, succeeded)
values ('t_a@example.test', 'iphash', false);

-- Act as a signed-in person (or anon) for the rest of the transaction until the next call.
create function pg_temp.act_as(person uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end;
$$;

create function pg_temp.act_as_anon() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  execute 'set local role anon';
end;
$$;

-- ─── Structure ───────────────────────────────────────────────────────────────

select ok(
  not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
  ),
  'every table in public has RLS enabled'
);
select has_schema('private', 'policy helpers live in the private schema');
select ok(
  not exists (select 1 from information_schema.role_table_grants
              where grantee = 'anon' and table_schema = 'public'),
  'anon has no privileges on any public table'
);

-- ─── Técnico with sector access (t_a) ────────────────────────────────────────
select pg_temp.act_as('11111111-0000-4000-8000-00000000000a');

select results_eq('select id from public.profiles', $$values ('11111111-0000-4000-8000-00000000000a'::uuid)$$,
  'técnico reads only their own profile');
select throws_ok('select work_id_hash from public.profiles', '42501', null,
  'técnico cannot read the work ID hash');
select is((select count(*)::int from public.sectors where id::text like '22222222-%'), 2, 'técnico reads all sectors');
select is((select count(*)::int from public.working_areas where id::text like '33333333-%'), 1, 'técnico reads working areas');
select results_eq('select sector_id from public.sector_access',
  $$values ('22222222-0000-4000-8000-000000000001'::uuid)$$, 'técnico reads only their own sector access');
select ok((select private.has_sector_access('22222222-0000-4000-8000-000000000001')), 'has access to S1');
select ok(not (select private.has_sector_access('22222222-0000-4000-8000-000000000002')), 'no access to S2');
select is((select count(*)::int from public.app_sessions), 1, 'técnico reads only their own sessions');
select is((select count(*)::int from public.app_devices), 1, 'técnico reads only their own devices');
select is((select count(*)::int from public.notification_prefs), 1, 'técnico reads only their own preferences');
select throws_ok('select * from public.sign_in_attempts', '42501', null, 'técnico cannot read sign-in attempts');

select lives_ok($$update public.profiles set locale = 'en' where id = '11111111-0000-4000-8000-00000000000a'$$,
  'técnico can change their own language');
select is((select locale::text from public.profiles where id = '11111111-0000-4000-8000-00000000000a'), 'en',
  'own language saved');
select throws_ok($$update public.profiles set role = 'team_lead' where id = '11111111-0000-4000-8000-00000000000a'$$,
  '42501', null, 'técnico cannot change their own role');
select throws_ok($$update public.profiles set is_active = true$$, '42501', null,
  'técnico cannot change active status');
select throws_ok($$insert into public.sector_access (profile_id, sector_id)
  values ('11111111-0000-4000-8000-00000000000a', '22222222-0000-4000-8000-000000000002')$$,
  '42501', null, 'técnico cannot grant themselves sector access');
select throws_ok($$insert into public.sectors (name) values ('S3')$$, '42501', null,
  'técnico cannot create sectors');
select lives_ok($$update public.notification_prefs set email_enabled = false
  where profile_id = '11111111-0000-4000-8000-00000000000a'$$, 'técnico can change their own preferences');

-- ─── Técnico without sector access (t_b) ─────────────────────────────────────
select pg_temp.act_as('11111111-0000-4000-8000-00000000000b');

select is((select count(*)::int from public.sector_access), 0, 'técnico without access sees no grants');
select ok(not (select private.has_sector_access('22222222-0000-4000-8000-000000000001')), 't_b has no access to S1');
select is((select count(*)::int from public.profiles), 1, 't_b reads only their own profile');

-- Updates on another person's row affect nothing (RLS filters it out).
update public.profiles set locale = 'en' where id = '11111111-0000-4000-8000-0000000000aa';
update public.notification_prefs set email_enabled = true where profile_id = '11111111-0000-4000-8000-00000000000a';
reset role;
select is((select locale::text from public.profiles where id = '11111111-0000-4000-8000-0000000000aa'), 'pt',
  'técnico cannot change another person''s language');
select is((select email_enabled from public.notification_prefs where profile_id = '11111111-0000-4000-8000-00000000000a'),
  false, 'técnico cannot change another person''s preferences (A''s choice kept)');
select pg_temp.act_as('11111111-0000-4000-8000-00000000000b');
select throws_ok($$insert into public.notification_prefs (profile_id) values ('11111111-0000-4000-8000-0000000000aa')$$,
  '42501', null, 'técnico cannot create preferences for someone else');

-- ─── Team Lead ───────────────────────────────────────────────────────────────
select pg_temp.act_as('11111111-0000-4000-8000-0000000000aa');

select is((select count(*)::int from public.profiles where id::text like '11111111-%'), 5, 'Team Lead reads every profile, inactive included');
select throws_ok('select work_id_hash from public.profiles', '42501', null,
  'Team Lead cannot read work ID hashes either');
select is((select count(*)::int from public.sector_access where profile_id::text like '11111111-%'), 2, 'Team Lead reads all sector access');
select is((select count(*)::int from public.app_sessions where profile_id::text like '11111111-%'), 2, 'Team Lead reads all sessions');
select is((select count(*)::int from public.app_devices where id::text like '44444444-%'), 2, 'Team Lead reads all devices');
select lives_ok($$insert into public.sector_access (profile_id, sector_id)
  values ('11111111-0000-4000-8000-00000000000b', '22222222-0000-4000-8000-000000000002')$$,
  'Team Lead grants sector access');
select lives_ok($$insert into public.sectors (name) values ('S3')$$, 'Team Lead creates sectors');
select is((select count(*)::int from public.notification_prefs), 0,
  'Team Lead does not read other people''s preferences');
select throws_ok('select * from public.sign_in_attempts', '42501', null, 'Team Lead cannot read sign-in attempts');
select throws_ok($$update public.profiles set role = 'consulta' where id = '11111111-0000-4000-8000-00000000000a'$$,
  '42501', null, 'Team Lead changes roles only through server functions (#29)');

-- ─── Consulta ────────────────────────────────────────────────────────────────
select pg_temp.act_as('11111111-0000-4000-8000-0000000000c0');

select is((select count(*)::int from public.profiles), 1, 'Consulta reads only their own profile');
select is((select count(*)::int from public.sectors where id::text like '22222222-%' or name = 'S3'), 3, 'Consulta reads sectors');
select throws_ok($$insert into public.working_areas (name, short_code) values ('X', 'X1')$$, '42501', null,
  'Consulta cannot create working areas');
select is((select count(*)::int from public.app_sessions), 0, 'Consulta reads no one else''s sessions');

-- ─── Deactivated técnico ─────────────────────────────────────────────────────
select pg_temp.act_as('11111111-0000-4000-8000-0000000000ff');

select is((select count(*)::int from public.profiles), 0, 'deactivated person reads no profile, not even their own');
select is((select count(*)::int from public.sectors), 0, 'deactivated person reads no sectors');
select is((select count(*)::int from public.sector_access), 0, 'deactivated person reads no sector access');
select ok(not (select private.has_sector_access('22222222-0000-4000-8000-000000000001')),
  'deactivation removes sector access at once');

-- ─── Anonymous ───────────────────────────────────────────────────────────────
select pg_temp.act_as_anon();

select throws_ok('select * from public.profiles', '42501', null, 'anon cannot read profiles');

select * from finish();

rollback;
