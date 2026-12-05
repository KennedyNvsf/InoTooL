-- Team management (ticket #29): only an active Team Lead adds, edits, deactivates and grants
-- sector access; deactivation signs the person out everywhere.
begin;

create extension if not exists pgtap with schema extensions;

select plan(20);

insert into auth.users (id, email, aud, role) values
  ('99999999-0000-4000-8000-0000000000aa', 'tm_tl@example.test', 'authenticated', 'authenticated'),
  ('99999999-0000-4000-8000-00000000000a', 'tm_a@example.test', 'authenticated', 'authenticated'),
  ('99999999-0000-4000-8000-00000000000c', 'tm_c@example.test', 'authenticated', 'authenticated'),
  ('99999999-0000-4000-8000-0000000000ff', 'tm_new@example.test', 'authenticated', 'authenticated'),
  ('99999999-0000-4000-8000-0000000000fe', 'tm_new2@example.test', 'authenticated', 'authenticated');

insert into public.profiles (id, full_name, email, work_id_hash, work_id_last4, role) values
  ('99999999-0000-4000-8000-0000000000aa', 'Team Lead', 'tm_tl@example.test', 'x', '1', 'team_lead'),
  ('99999999-0000-4000-8000-00000000000a', 'Técnico A', 'tm_a@example.test', 'x', '2', 'tecnico'),
  ('99999999-0000-4000-8000-00000000000c', 'Consulta C', 'tm_c@example.test', 'x', '3', 'consulta');

insert into public.sectors (id, name, position) values ('99999999-3333-4000-8000-000000000001', 'Teste', 99);

select public.open_app_session('99999999-0000-4000-8000-00000000000a', '99999999-1111-4000-8000-000000000001', false, 'ua', 'iPhone');
insert into auth.sessions (id, user_id) values ('99999999-2222-4000-8000-000000000001', '99999999-0000-4000-8000-00000000000a');

create function pg_temp.act_as(person uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end;
$$;

-- Privileges.
select ok(not has_function_privilege('anon', 'public.team_create_profile(uuid, text, text, text, public.app_role)', 'execute'),
  'anon cannot add people');
select ok(not has_function_privilege('anon', 'public.team_set_active(uuid, boolean)', 'execute'),
  'anon cannot change access');

-- A técnico and a Consulta are refused everything.
select pg_temp.act_as('99999999-0000-4000-8000-00000000000a');
select throws_ok($$select public.team_create_profile('99999999-0000-4000-8000-0000000000ff', 'Novo', 'tm_new@example.test', '4001', 'tecnico')$$,
  '42501', null, 'a técnico cannot add people');
select throws_ok($$select public.team_update_person('99999999-0000-4000-8000-00000000000a', 'Eu', 'team_lead')$$,
  '42501', null, 'a técnico cannot promote themselves');
select throws_ok($$select public.team_set_active('99999999-0000-4000-8000-00000000000c', false)$$,
  '42501', null, 'a técnico cannot deactivate anyone');
select throws_ok($$insert into public.sector_access (profile_id, sector_id, granted_by) values ('99999999-0000-4000-8000-00000000000a', '99999999-3333-4000-8000-000000000001', '99999999-0000-4000-8000-00000000000a')$$,
  '42501', null, 'a técnico cannot grant themselves sector access');

select pg_temp.act_as('99999999-0000-4000-8000-00000000000c');
select throws_ok($$select public.team_create_profile('99999999-0000-4000-8000-0000000000ff', 'Novo', 'tm_new@example.test', '4001', 'tecnico')$$,
  '42501', null, 'a Consulta cannot add people');
select throws_ok($$select public.team_set_active('99999999-0000-4000-8000-00000000000a', false)$$,
  '42501', null, 'a Consulta cannot deactivate anyone');

-- The Team Lead.
select pg_temp.act_as('99999999-0000-4000-8000-0000000000aa');
select lives_ok($$select public.team_create_profile('99999999-0000-4000-8000-0000000000ff', ' Novo Técnico ', 'TM_NEW@example.test', 'AB-4001', 'tecnico')$$,
  'a Team Lead adds a person');
reset role;
select results_eq(
  $$select full_name, email, work_id_last4, role::text, created_by::text, is_active from public.profiles where id = '99999999-0000-4000-8000-0000000000ff'$$,
  $$values ('Novo Técnico'::text, 'tm_new@example.test'::text, '4001'::text, 'tecnico'::text, '99999999-0000-4000-8000-0000000000aa'::text, true)$$,
  'the profile is stored with the work ID hashed, the last 4 and who added them');
select isnt((select work_id_hash from public.profiles where id = '99999999-0000-4000-8000-0000000000ff'), 'AB-4001',
  'the work ID is not stored in clear');
select pg_temp.act_as('99999999-0000-4000-8000-0000000000aa');
select throws_ok($$select public.team_create_profile('99999999-0000-4000-8000-0000000000fe', 'Outro', 'tm_new@example.test', '4002', 'tecnico')$$,
  '23505', null, 'the same email cannot be added twice');

select lives_ok($$select public.team_update_person('99999999-0000-4000-8000-00000000000a', 'Técnico Alfa', 'consulta')$$,
  'a Team Lead changes a name and role');
select throws_ok($$select public.team_update_person('99999999-0000-4000-8000-0000000000aa', 'Team Lead', 'tecnico')$$,
  '22023', null, 'a Team Lead cannot change their own role');
select lives_ok($$insert into public.sector_access (profile_id, sector_id, granted_by) values ('99999999-0000-4000-8000-0000000000ff', '99999999-3333-4000-8000-000000000001', '99999999-0000-4000-8000-0000000000aa')$$,
  'a Team Lead grants sector access');

select throws_ok($$select public.team_set_active('99999999-0000-4000-8000-0000000000aa', false)$$,
  '22023', null, 'a Team Lead cannot deactivate themselves');
select lives_ok($$select public.team_set_active('99999999-0000-4000-8000-00000000000a', false)$$,
  'a Team Lead deactivates a person');
reset role;
select is((select count(*)::int from public.app_sessions where profile_id = '99999999-0000-4000-8000-00000000000a' and revoked_reason = 'deactivated'), 1,
  'the person''s sessions are revoked as deactivated');
select is((select count(*)::int from auth.sessions where user_id = '99999999-0000-4000-8000-00000000000a'), 0,
  'the person is signed out of Auth everywhere');

select pg_temp.act_as('99999999-0000-4000-8000-0000000000aa');
select public.team_set_active('99999999-0000-4000-8000-00000000000a', true);
reset role;
select is((select is_active from public.profiles where id = '99999999-0000-4000-8000-00000000000a'), true,
  'reactivation restores access');

select * from finish();
rollback;
