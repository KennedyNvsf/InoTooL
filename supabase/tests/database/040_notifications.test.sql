-- Notifications outbox (ticket #24): dedupe, claim-once, lease, retry, failure, RLS, privileges.
begin;

create extension if not exists pgtap with schema extensions;

select plan(25);

insert into auth.users (id, email, aud, role) values
  ('44444444-0000-4000-8000-00000000000a', 'n_a@example.test', 'authenticated', 'authenticated'),
  ('44444444-0000-4000-8000-00000000000b', 'n_b@example.test', 'authenticated', 'authenticated'),
  ('44444444-0000-4000-8000-0000000000aa', 'n_tl@example.test', 'authenticated', 'authenticated');

insert into public.profiles (id, full_name, email, work_id_hash, work_id_last4, role, locale) values
  ('44444444-0000-4000-8000-00000000000a', 'Técnico A', 'n_a@example.test', 'x', '1', 'tecnico', 'pt'),
  ('44444444-0000-4000-8000-00000000000b', 'Técnico B', 'n_b@example.test', 'x', '2', 'tecnico', 'en'),
  ('44444444-0000-4000-8000-0000000000aa', 'Team Lead', 'n_tl@example.test', 'x', '3', 'team_lead', 'pt');

create function pg_temp.act_as(person uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end;
$$;

-- Privileges: only the server (secret key) writes or claims.
select ok(not has_function_privilege('authenticated', 'public.enqueue_notification(text, text, uuid, public.notification_channel, jsonb)', 'execute'),
  'signed-in users cannot enqueue');
select ok(not has_function_privilege('authenticated', 'public.claim_notifications(integer, interval, integer)', 'execute'),
  'signed-in users cannot claim');
select ok(not has_function_privilege('anon', 'public.complete_notification(uuid, text)', 'execute'),
  'anon cannot complete');
select ok(not has_function_privilege('authenticated', 'public.fail_notification(uuid, text, timestamptz)', 'execute'),
  'signed-in users cannot fail a notification');
select ok(not has_table_privilege('authenticated', 'public.notifications', 'insert'),
  'signed-in users cannot insert rows directly');

-- Dedupe: the same event for the same person and channel is stored once.
select isnt(public.enqueue_notification('test_email', 'test:1', '44444444-0000-4000-8000-00000000000a', 'email', '{"n":1}'),
  null, 'enqueue returns an id');
select is(public.enqueue_notification('test_email', 'test:1', '44444444-0000-4000-8000-00000000000a', 'email', '{"n":2}'),
  (select id from public.notifications where dedupe_key = 'test:1'), 'enqueueing the same event again returns the same row');
select is((select count(*)::int from public.notifications where dedupe_key = 'test:1'), 1, 'only one row for a repeated event');
select is((select payload->>'n' from public.notifications where dedupe_key = 'test:1'), '1', 'the first payload is kept');
select lives_ok($$select public.enqueue_notification('test_email', 'test:1', '44444444-0000-4000-8000-00000000000b')$$,
  'the same event for another person is a separate row');
select throws_ok($$select public.enqueue_notification('not_an_event', 'x', '44444444-0000-4000-8000-00000000000a')$$,
  '23514', null, 'unknown events are refused');

-- Claim: each due row goes to exactly one claim, with the recipient's address and language.
select results_eq(
  $$select recipient_email, recipient_locale::text, attempts from public.claim_notifications(10) order by recipient_email$$,
  $$values ('n_a@example.test'::text, 'pt'::text, 1), ('n_b@example.test'::text, 'en'::text, 1)$$,
  'a claim returns due rows with the recipient email and locale, attempt 1');
select is((select count(*)::int from public.claim_notifications(10)), 0,
  'a second claim gets nothing while the first holds them (no double send)');
select is((select count(*)::int from public.notifications where dedupe_key = 'test:1' and status = 'sending'), 2,
  'claimed rows are marked sending');

-- Complete and fail.
select ok(public.complete_notification(
  (select id from public.notifications where recipient_id = '44444444-0000-4000-8000-00000000000a'), 'msg_1'),
  'a claimed row can be completed');
select is((select status::text from public.notifications where recipient_id = '44444444-0000-4000-8000-00000000000a'), 'sent',
  'completed rows are sent');
select ok(not public.complete_notification(
  (select id from public.notifications where recipient_id = '44444444-0000-4000-8000-00000000000a'), 'msg_2'),
  'a row that is no longer claimed cannot be completed again');

select ok(public.fail_notification(
  (select id from public.notifications where recipient_id = '44444444-0000-4000-8000-00000000000b'), 'Timeout', now() + interval '1 minute'),
  'a failed send can be retried later');
select results_eq(
  $$select status::text, last_error from public.notifications where recipient_id = '44444444-0000-4000-8000-00000000000b'$$,
  $$values ('queued'::text, 'Timeout'::text)$$, 'a retried row is queued again with the error kept');
select is((select count(*)::int from public.claim_notifications(10)), 0, 'a retry is not claimed before its time');

-- Lease: a claim that was never completed (crashed function) is picked up again; repeated
-- interruptions give up instead of looping forever.
update public.notifications set status = 'sending', claimed_at = now() - interval '10 minutes', attempts = 2
where recipient_id = '44444444-0000-4000-8000-00000000000b';
select is((select attempts from public.claim_notifications(10)), 3, 'an expired claim is claimed again, attempt 3');
update public.notifications set claimed_at = now() - interval '10 minutes', attempts = 6
where recipient_id = '44444444-0000-4000-8000-00000000000b';
select is((select count(*)::int from public.claim_notifications(10)), 0, 'after 6 interrupted attempts it is not claimed again');
select is((select status::text from public.notifications where recipient_id = '44444444-0000-4000-8000-00000000000b'), 'failed',
  'and it is marked failed, so it shows as «Aviso não entregue»');

-- RLS: a person reads their own notifications; the Team Lead reads all.
select pg_temp.act_as('44444444-0000-4000-8000-00000000000b');
select is((select count(*)::int from public.notifications where dedupe_key = 'test:1'), 1,
  'a técnico sees only their own notifications');
select pg_temp.act_as('44444444-0000-4000-8000-0000000000aa');
select is((select count(*)::int from public.notifications where dedupe_key = 'test:1'), 2,
  'the Team Lead sees everyone''s, for «Aviso não entregue»');
reset role;

select * from finish();
rollback;
