-- Web push (ticket #96): subscribing and unsubscribing this device, who reads subscriptions,
-- a device passed to someone else, and task events writing a push row next to the email.
begin;

create extension if not exists pgtap with schema extensions;

select plan(12);

insert into auth.users (id, email, aud, role) values
  ('efefefef-0000-4000-8000-0000000000aa', 'ps_tl@example.test', 'authenticated', 'authenticated'),
  ('efefefef-0000-4000-8000-00000000000a', 'ps_a@example.test', 'authenticated', 'authenticated'),
  ('efefefef-0000-4000-8000-00000000000b', 'ps_b@example.test', 'authenticated', 'authenticated');
insert into public.profiles (id, full_name, email, work_id_hash, work_id_last4, role, is_active) values
  ('efefefef-0000-4000-8000-0000000000aa', 'Team Lead PS', 'ps_tl@example.test', 'x', '1', 'team_lead', true),
  ('efefefef-0000-4000-8000-00000000000a', 'Técnico PA', 'ps_a@example.test', 'x', '2', 'tecnico', true),
  ('efefefef-0000-4000-8000-00000000000b', 'Técnico PB', 'ps_b@example.test', 'x', '3', 'tecnico', true);

insert into public.sectors (id, name, position) values ('efefefef-3333-4000-8000-000000000001', 'Teste PS', 97);
insert into public.working_areas (id, name, short_code, position)
values ('efefefef-5555-4000-8000-000000000001', 'Área PS', 'PSA', 97);
insert into public.sector_areas (sector_id, working_area_id)
values ('efefefef-3333-4000-8000-000000000001', 'efefefef-5555-4000-8000-000000000001');
insert into public.machine_templates (id, sector_id, model_name)
values ('efefefef-4444-4000-8000-000000000001', 'efefefef-3333-4000-8000-000000000001', 'Modelo PS');
insert into public.plans (id, template_id, name, interval_days) values
  ('efefefef-8888-4000-8000-000000000001', 'efefefef-4444-4000-8000-000000000001', 'Limpeza PS', 30);
insert into public.machines (id, name, sector_id, working_area_id, template_id) values
  ('efefefef-6666-4000-8000-000000000001', 'PS1', 'efefefef-3333-4000-8000-000000000001',
   'efefefef-5555-4000-8000-000000000001', 'efefefef-4444-4000-8000-000000000001');

create function pg_temp.act_as(person uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end;
$$;

-- Subscribing
select pg_temp.act_as('efefefef-0000-4000-8000-00000000000a');
select lives_ok(
  $$select public.save_push_subscription('https://push.example.test/a1', 'key-a1', 'auth-a1', 'Chrome')$$,
  'a técnico subscribes this device');
select is((select count(*)::integer from public.push_subscriptions), 1,
  'and reads their own subscription');
select is((select push_enabled from public.notification_prefs
           where profile_id = 'efefefef-0000-4000-8000-00000000000a'), true,
  'subscribing turns push on');
select throws_ok(
  $$insert into public.push_subscriptions (profile_id, endpoint, p256dh, auth)
    values ('efefefef-0000-4000-8000-00000000000a', 'https://push.example.test/x', 'k', 'a')$$,
  '42501', null, 'nobody writes subscriptions directly');
select throws_ok(
  $$select public.save_push_subscription('http://push.example.test/a2', 'k', 'a')$$,
  '23514', null, 'an endpoint that is not https is refused');

select pg_temp.act_as('efefefef-0000-4000-8000-00000000000b');
select is((select count(*)::integer from public.push_subscriptions), 0,
  'another técnico reads none of them');

-- The same browser, now used by B, belongs to B.
select lives_ok(
  $$select public.save_push_subscription('https://push.example.test/a1', 'key-b', 'auth-b')$$,
  'a device passed to someone else can be subscribed by them');
reset role;
select is(
  (select profile_id from public.push_subscriptions where endpoint = 'https://push.example.test/a1'),
  'efefefef-0000-4000-8000-00000000000b'::uuid, 'and it now belongs to them alone');

-- Task events write a push row only for someone with push on and a device.
select set_config('request.jwt.claims',
  json_build_object('sub', 'efefefef-0000-4000-8000-0000000000aa', 'role', 'authenticated')::text, true);
update public.tasks set assigned_to = 'efefefef-0000-4000-8000-00000000000b'
where machine_id = 'efefefef-6666-4000-8000-000000000001' and status in ('scheduled', 'due_soon', 'due', 'overdue');
select is(
  (select array_agg(channel::text order by channel) from public.notifications
   where event = 'task_assigned' and recipient_id = 'efefefef-0000-4000-8000-00000000000b'),
  array['email', 'push'], 'an assignment sends email and push to someone with push on');

update public.tasks set assigned_to = 'efefefef-0000-4000-8000-00000000000a'
where machine_id = 'efefefef-6666-4000-8000-000000000001' and status in ('scheduled', 'due_soon', 'due', 'overdue');
select is(
  (select array_agg(channel::text) from public.notifications
   where event = 'task_assigned' and recipient_id = 'efefefef-0000-4000-8000-00000000000a'),
  array['email'], 'push on but no device left (it was passed on): email only');

-- Unsubscribing
select pg_temp.act_as('efefefef-0000-4000-8000-00000000000b');
select public.remove_push_subscription('https://push.example.test/a1');
reset role;
select is((select count(*)::integer from public.push_subscriptions
           where profile_id = 'efefefef-0000-4000-8000-00000000000b'), 0,
  'unsubscribing removes the device');
select is((select push_enabled from public.notification_prefs
           where profile_id = 'efefefef-0000-4000-8000-00000000000b'), false,
  'and turns push off when it was the last one');

select * from finish();
rollback;
