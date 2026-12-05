-- «Não fui eu» links (ticket #25): privileges, single use, expiry, global sign-out, N-06 queued.
begin;

create extension if not exists pgtap with schema extensions;

select plan(17);

insert into auth.users (id, email, aud, role) values
  ('55555555-0000-4000-8000-00000000000a', 'nm_a@example.test', 'authenticated', 'authenticated'),
  ('55555555-0000-4000-8000-00000000000b', 'nm_b@example.test', 'authenticated', 'authenticated'),
  ('55555555-0000-4000-8000-0000000000aa', 'nm_tl@example.test', 'authenticated', 'authenticated');

insert into public.profiles (id, full_name, email, work_id_hash, work_id_last4, role, locale) values
  ('55555555-0000-4000-8000-00000000000a', 'Joana Ferreira', 'nm_a@example.test', 'x', '2087', 'tecnico', 'pt'),
  ('55555555-0000-4000-8000-00000000000b', 'Rui Costa', 'nm_b@example.test', 'x', '3001', 'tecnico', 'pt'),
  ('55555555-0000-4000-8000-0000000000aa', 'Nuno Silva', 'nm_tl@example.test', 'x', '0001', 'team_lead', 'pt');

-- Only this test's Team Lead is active (the dev seed has its own); rolled back at the end.
update public.profiles set is_active = false
where role = 'team_lead' and id <> '55555555-0000-4000-8000-0000000000aa';

-- Two devices and sessions for A (one is the "new device"), one for B.
select public.open_app_session('55555555-0000-4000-8000-00000000000a', '55555555-1111-4000-8000-000000000001', false, 'ua', 'Windows');
select public.open_app_session('55555555-0000-4000-8000-00000000000a', '55555555-1111-4000-8000-000000000002', true, 'ua', 'Android');
select public.open_app_session('55555555-0000-4000-8000-00000000000b', '55555555-1111-4000-8000-000000000003', false, 'ua', 'iPhone');

insert into auth.sessions (id, user_id) values
  ('55555555-2222-4000-8000-000000000001', '55555555-0000-4000-8000-00000000000a'),
  ('55555555-2222-4000-8000-000000000002', '55555555-0000-4000-8000-00000000000a'),
  ('55555555-2222-4000-8000-000000000003', '55555555-0000-4000-8000-00000000000b');

create temp table link_ids (name text primary key, id uuid);
insert into link_ids
select 'a', public.create_not_me_link(s.id, 'Chrome')
from public.app_sessions s join public.app_devices d on d.id = s.device_id
where d.device_key = '55555555-1111-4000-8000-000000000002';

-- Privileges: the token is a capability, server only.
select ok(not has_function_privilege('authenticated', 'public.create_not_me_link(uuid, text, interval)', 'execute'),
  'signed-in users cannot create links');
select ok(not has_function_privilege('anon', 'public.use_not_me_link(uuid)', 'execute'),
  'anon cannot use a link directly');
select ok(not has_table_privilege('authenticated', 'public.not_me_links', 'select'),
  'signed-in users cannot read links');

select is((select expires_at - created_at from public.not_me_links where id = (select id from link_ids where name = 'a')),
  interval '7 days', 'a link expires after 7 days by default');
select throws_ok($$select public.create_not_me_link(gen_random_uuid(), 'Chrome')$$,
  'P0002', null, 'a link needs an existing session');

-- Unknown link: nothing changes.
select is((select outcome from public.use_not_me_link(gen_random_uuid())), 'invalid', 'an unknown link is invalid');

-- Using the link.
select results_eq(
  $$select outcome, team_lead_name, revoked_sessions from public.use_not_me_link((select id from link_ids where name = 'a'))$$,
  $$values ('ok'::text, 'Nuno Silva'::text, 2)$$,
  'the link revokes both of A''s sessions and names the Team Lead');
select is((select count(*)::int from public.app_sessions
  where profile_id = '55555555-0000-4000-8000-00000000000a' and revoked_reason = 'not_me'), 2,
  'every session of A is marked revoked with reason not_me');
select is((select count(*)::int from auth.sessions where user_id = '55555555-0000-4000-8000-00000000000a'), 0,
  'A is signed out of Supabase Auth everywhere');
select is((select count(*)::int from public.app_sessions
  where profile_id = '55555555-0000-4000-8000-00000000000b' and revoked_at is null), 1,
  'other people''s sessions stay open');
select is((select count(*)::int from auth.sessions where user_id = '55555555-0000-4000-8000-00000000000b'), 1,
  'other people stay signed in');

-- N-06 to the Team Lead.
select results_eq(
  $$select recipient_id, payload->>'personName', payload->>'workIdLast4', payload->>'os', (payload->>'isShared')::boolean
    from public.notifications where event = 'unrecognised_sign_in'$$,
  $$values ('55555555-0000-4000-8000-0000000000aa'::uuid, 'Joana Ferreira'::text, '2087'::text, 'Android'::text, true)$$,
  'N-06 is queued once for the Team Lead with the session details');

-- Single use.
select is((select outcome from public.use_not_me_link((select id from link_ids where name = 'a'))), 'used',
  'a used link is refused');
select is((select count(*)::int from public.notifications where event = 'unrecognised_sign_in'), 1,
  'reusing the link queues nothing more');

-- Expired.
insert into link_ids
select 'b', public.create_not_me_link(s.id, 'Safari', interval '1 second')
from public.app_sessions s where s.profile_id = '55555555-0000-4000-8000-00000000000b';
update public.not_me_links set created_at = now() - interval '2 days', expires_at = now() - interval '1 day'
where id = (select id from link_ids where name = 'b');
select is((select outcome from public.use_not_me_link((select id from link_ids where name = 'b'))), 'expired',
  'an expired link is refused');
select is((select count(*)::int from public.app_sessions
  where profile_id = '55555555-0000-4000-8000-00000000000b' and revoked_at is null), 1,
  'an expired link revokes nothing');

-- The person who pressed «Não fui eu» is not emailed N-06.
select is((select count(*)::int from public.notifications where recipient_id = '55555555-0000-4000-8000-00000000000a'), 0,
  'the person themselves gets no N-06');

select * from finish();
rollback;
