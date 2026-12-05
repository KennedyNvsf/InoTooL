-- First access (ticket #27): complete_first_access saves the choice once, for the caller only.
begin;

create extension if not exists pgtap with schema extensions;

select plan(9);

insert into auth.users (id, email, aud, role) values
  ('77777777-0000-4000-8000-00000000000a', 'fa_a@example.test', 'authenticated', 'authenticated'),
  ('77777777-0000-4000-8000-00000000000b', 'fa_b@example.test', 'authenticated', 'authenticated');

insert into public.profiles (id, full_name, email, work_id_hash, work_id_last4, role) values
  ('77777777-0000-4000-8000-00000000000a', 'Técnico A', 'fa_a@example.test', 'x', '1', 'tecnico'),
  ('77777777-0000-4000-8000-00000000000b', 'Técnico B', 'fa_b@example.test', 'x', '2', 'tecnico');
insert into public.notification_prefs (profile_id) values ('77777777-0000-4000-8000-00000000000a');

create function pg_temp.act_as(person uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end;
$$;

select ok(not has_function_privilege('anon', 'public.complete_first_access(boolean)', 'execute'),
  'anon cannot complete first access');
select ok(not has_column_privilege('authenticated', 'public.profiles', 'onboarded_at', 'update'),
  'signed-in users cannot set onboarded_at directly');

select pg_temp.act_as('77777777-0000-4000-8000-00000000000a');
select is((select onboarded_at from public.profiles where id = '77777777-0000-4000-8000-00000000000a'), null,
  'a new person has not finished first access');
select lives_ok($$select public.complete_first_access(false)$$, 'completing first access works');
select isnt((select onboarded_at from public.profiles where id = '77777777-0000-4000-8000-00000000000a'), null,
  'onboarded_at is set');
select is((select email_enabled from public.notification_prefs where profile_id = '77777777-0000-4000-8000-00000000000a'), false,
  'the email choice is saved');

reset role;
update public.profiles set onboarded_at = '2026-12-01T10:00:00Z' where id = '77777777-0000-4000-8000-00000000000a';
select pg_temp.act_as('77777777-0000-4000-8000-00000000000a');
select public.complete_first_access(true);
select is((select onboarded_at from public.profiles where id = '77777777-0000-4000-8000-00000000000a'),
  '2026-12-01T10:00:00Z'::timestamptz, 'running it again keeps the first date');

-- B has no preferences row yet (created outside create_profile): one is made.
select pg_temp.act_as('77777777-0000-4000-8000-00000000000b');
select public.complete_first_access(true);
reset role;
select is((select email_enabled from public.notification_prefs where profile_id = '77777777-0000-4000-8000-00000000000b'), true,
  'a missing preferences row is created');
select is((select count(*)::int from public.profiles where onboarded_at is not null
  and id in ('77777777-0000-4000-8000-00000000000a', '77777777-0000-4000-8000-00000000000b')), 2,
  'each person only completes their own first access');

select * from finish();
rollback;
