-- Profile «Terminar as outras sessões» (ticket #28): keeps this browser, ends the rest, own only.
begin;

create extension if not exists pgtap with schema extensions;

select plan(7);

insert into auth.users (id, email, aud, role) values
  ('88888888-0000-4000-8000-00000000000a', 'eo_a@example.test', 'authenticated', 'authenticated'),
  ('88888888-0000-4000-8000-00000000000b', 'eo_b@example.test', 'authenticated', 'authenticated');

insert into public.profiles (id, full_name, email, work_id_hash, work_id_last4, role) values
  ('88888888-0000-4000-8000-00000000000a', 'Técnico A', 'eo_a@example.test', 'x', '1', 'tecnico'),
  ('88888888-0000-4000-8000-00000000000b', 'Técnico B', 'eo_b@example.test', 'x', '2', 'tecnico');

create temp table s (name text primary key, id uuid);
grant select on s to authenticated;
insert into s select 'here', session_id from public.open_app_session('88888888-0000-4000-8000-00000000000a', '88888888-1111-4000-8000-000000000001', false, 'ua', 'iPhone');
insert into s select 'laptop', session_id from public.open_app_session('88888888-0000-4000-8000-00000000000a', '88888888-1111-4000-8000-000000000002', true, 'ua', 'Windows');
insert into s select 'other', session_id from public.open_app_session('88888888-0000-4000-8000-00000000000b', '88888888-1111-4000-8000-000000000003', false, 'ua', 'Android');

insert into auth.sessions (id, user_id) values
  ('88888888-2222-4000-8000-000000000001', '88888888-0000-4000-8000-00000000000a'),
  ('88888888-2222-4000-8000-000000000002', '88888888-0000-4000-8000-00000000000a'),
  ('88888888-2222-4000-8000-000000000003', '88888888-0000-4000-8000-00000000000b');

select ok(not has_function_privilege('anon', 'public.end_other_sessions(uuid)', 'execute'),
  'anon cannot end sessions');

-- A, signed in with Auth session ...001 on the "here" browser.
select set_config('request.jwt.claims', json_build_object('sub', '88888888-0000-4000-8000-00000000000a',
  'role', 'authenticated', 'session_id', '88888888-2222-4000-8000-000000000001')::text, true);
set local role authenticated;

select is(public.end_other_sessions((select id from s where name = 'here')), 1, 'one other app session ended');

reset role;
select is((select revoked_at from public.app_sessions where id = (select id from s where name = 'here')), null,
  'this browser stays signed in');
select is((select revoked_reason::text from public.app_sessions where id = (select id from s where name = 'laptop')), 'sign_out',
  'the other browser is signed out');
select results_eq($$select id::text from auth.sessions where user_id = '88888888-0000-4000-8000-00000000000a'$$,
  $$values ('88888888-2222-4000-8000-000000000001')$$, 'only the current Auth session remains');
select is((select count(*)::int from auth.sessions where user_id = '88888888-0000-4000-8000-00000000000b'), 1,
  'other people stay signed in');
select is((select revoked_at from public.app_sessions where id = (select id from s where name = 'other')), null,
  'other people''s app sessions are untouched');

select * from finish();
rollback;
