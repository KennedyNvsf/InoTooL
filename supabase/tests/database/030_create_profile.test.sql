-- create_profile (ticket #23): profile + preferences with a bcrypt work ID; server-only.
begin;

create extension if not exists pgtap with schema extensions;

select plan(9);

insert into auth.users (id, email, aud, role) values
  ('77777777-0000-4000-8000-000000000001', 'new.lead@example.test', 'authenticated', 'authenticated'),
  ('77777777-0000-4000-8000-000000000002', 'bad@example.test', 'authenticated', 'authenticated');

select ok(not has_function_privilege('authenticated', 'public.create_profile(uuid, text, text, text, public.app_role)', 'execute'),
  'signed-in users cannot call create_profile');
select ok(not has_function_privilege('anon', 'public.create_profile(uuid, text, text, text, public.app_role)', 'execute'),
  'anon cannot call create_profile');

select is(
  public.create_profile('77777777-0000-4000-8000-000000000001', '  Nova Líder ', ' New.Lead@Example.TEST ', ' TL-0042 ', 'team_lead'),
  '77777777-0000-4000-8000-000000000001'::uuid, 'returns the profile id');

select results_eq(
  $$select full_name, email, work_id_last4, role::text, is_active from public.profiles
    where id = '77777777-0000-4000-8000-000000000001'$$,
  $$values ('Nova Líder'::text, 'new.lead@example.test'::text, '0042'::text, 'team_lead'::text, true)$$,
  'name trimmed, email normalised, last 4 of the work ID kept, role set, active');
select isnt((select work_id_hash from public.profiles where id = '77777777-0000-4000-8000-000000000001'), 'TL-0042',
  'the work ID is not stored in clear');
select is((select outcome from public.verify_sign_in('new.lead@example.test', 'TL-0042', 'ip-x')), 'ok',
  'the new person can sign in with that work ID');
select is((select count(*)::int from public.notification_prefs where profile_id = '77777777-0000-4000-8000-000000000001'), 1,
  'notification preferences are created (email on by default)');

select throws_ok(
  $$select public.create_profile('77777777-0000-4000-8000-000000000002', 'Bad', 'bad@example.test', 'has space', 'tecnico')$$,
  '22023', null, 'a work ID with spaces or symbols is refused');
select throws_ok(
  $$select public.create_profile('77777777-0000-4000-8000-000000000002', 'Dup', 'NEW.LEAD@example.test', '1', 'tecnico')$$,
  '23505', null, 'an email already in use (any case) is refused');

select * from finish();

rollback;
