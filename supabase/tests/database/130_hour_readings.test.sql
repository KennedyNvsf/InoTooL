-- Hour readings (ticket #58): who can record, lower manual readings rejected, append-only, MQTT
-- dedupe, current hours, and hour-based tasks moving with readings.
begin;

create extension if not exists pgtap with schema extensions;

select plan(20);

insert into auth.users (id, email, aud, role) values
  ('dddddddd-0000-4000-8000-0000000000aa', 'hr_tl@example.test', 'authenticated', 'authenticated'),
  ('dddddddd-0000-4000-8000-00000000000a', 'hr_a@example.test', 'authenticated', 'authenticated'),
  ('dddddddd-0000-4000-8000-00000000000b', 'hr_b@example.test', 'authenticated', 'authenticated'),
  ('dddddddd-0000-4000-8000-00000000000c', 'hr_c@example.test', 'authenticated', 'authenticated');

insert into public.profiles (id, full_name, email, work_id_hash, work_id_last4, role, is_active) values
  ('dddddddd-0000-4000-8000-0000000000aa', 'Team Lead', 'hr_tl@example.test', 'x', '1', 'team_lead', true),
  ('dddddddd-0000-4000-8000-00000000000a', 'Técnico com setor', 'hr_a@example.test', 'x', '2', 'tecnico', true),
  ('dddddddd-0000-4000-8000-00000000000b', 'Técnico sem setor', 'hr_b@example.test', 'x', '3', 'tecnico', true),
  ('dddddddd-0000-4000-8000-00000000000c', 'Consulta', 'hr_c@example.test', 'x', '4', 'consulta', true);

insert into public.sectors (id, name, position) values ('dddddddd-3333-4000-8000-000000000001', 'Teste HR', 94);
insert into public.sector_access (profile_id, sector_id)
values ('dddddddd-0000-4000-8000-00000000000a', 'dddddddd-3333-4000-8000-000000000001');
insert into public.working_areas (id, name, short_code, position)
values ('dddddddd-5555-4000-8000-000000000001', 'Área HR', 'HRA', 94);
insert into public.sector_areas (sector_id, working_area_id)
values ('dddddddd-3333-4000-8000-000000000001', 'dddddddd-5555-4000-8000-000000000001');
insert into public.machine_templates (id, sector_id, model_name)
values ('dddddddd-4444-4000-8000-000000000001', 'dddddddd-3333-4000-8000-000000000001', 'Modelo HR');
insert into public.plans (id, template_id, name, interval_hours, warn_hours)
values ('dddddddd-8888-4000-8000-000000000001', 'dddddddd-4444-4000-8000-000000000001', '2000 h', 2000, 150);
insert into public.machines (id, name, sector_id, working_area_id, template_id) values
  ('dddddddd-6666-4000-8000-000000000001', 'Cont1', 'dddddddd-3333-4000-8000-000000000001',
   'dddddddd-5555-4000-8000-000000000001', 'dddddddd-4444-4000-8000-000000000001');

-- The machine was added yesterday: its cycle starts before the readings below.
update public.tasks set cycle_start_at = now() - interval '1 day'
where machine_id = 'dddddddd-6666-4000-8000-000000000001';

create function pg_temp.act_as(person uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end;
$$;

select is((select due_hours from public.tasks where machine_id = 'dddddddd-6666-4000-8000-000000000001'), null,
  'no hours yet: the hour-based deadline is unknown');
select ok(not has_table_privilege('authenticated', 'public.hour_readings', 'insert'),
  'readings are only written through the function');

-- Who can record.
select pg_temp.act_as('dddddddd-0000-4000-8000-00000000000c');
select throws_ok($$select public.record_hours_reading('dddddddd-6666-4000-8000-000000000001', 31250, now() - interval '3 hours')$$,
  '42501', null, 'Consulta cannot record hours');
select pg_temp.act_as('dddddddd-0000-4000-8000-00000000000b');
select throws_ok($$select public.record_hours_reading('dddddddd-6666-4000-8000-000000000001', 31250, now() - interval '3 hours')$$,
  '42501', null, 'a técnico without the sector or a task cannot record hours');

select pg_temp.act_as('dddddddd-0000-4000-8000-00000000000a');
select lives_ok($$select public.record_hours_reading('dddddddd-6666-4000-8000-000000000001', 31250, now() - interval '3 hours')$$,
  'a técnico with the sector records hours');
select results_eq(
  $$select cycle_start_hours, due_hours, warn_hours, status::text from public.tasks where machine_id = 'dddddddd-6666-4000-8000-000000000001'$$,
  $$values (31250.0::numeric, 33250.0::numeric, 33100.0::numeric, 'scheduled')$$,
  'the first reading sets the cycle''s starting hours and the deadline');

-- Rules.
select throws_like($$select public.record_hours_reading('dddddddd-6666-4000-8000-000000000001', 31000, now() - interval '2 hours')$$,
  'hours_below_previous', 'a manual reading below the previous one is rejected');
select lives_ok($$select public.record_hours_reading('dddddddd-6666-4000-8000-000000000001', 31250, now() - interval '2 hours')$$,
  'the same reading again is fine');
select throws_ok($$select public.record_hours_reading('dddddddd-6666-4000-8000-000000000001', 31300, now() + interval '1 hour')$$,
  '22007', null, 'a reading in the future is rejected');

-- Hours move the task.
select lives_ok($$select public.record_hours_reading('dddddddd-6666-4000-8000-000000000001', 33120, now() - interval '1 hour')$$,
  'a later reading is recorded');
select is((select status::text from public.tasks where machine_id = 'dddddddd-6666-4000-8000-000000000001'), 'due_soon',
  'inside the hour warning the task is A vencer');
select lives_ok($$select public.record_hours_reading('dddddddd-6666-4000-8000-000000000001', 33260, now() - interval '30 minutes')$$,
  'the machine passes the target');
select is((select status::text from public.tasks where machine_id = 'dddddddd-6666-4000-8000-000000000001'), 'due',
  'reaching the hours makes the task due');
select is((select hours_reached_at from public.tasks where machine_id = 'dddddddd-6666-4000-8000-000000000001'),
  (select read_at from public.hour_readings where machine_id = 'dddddddd-6666-4000-8000-000000000001' and reading = 33260),
  'hours reached is dated from the reading itself');
select is((select health from public.machine_health(array['dddddddd-6666-4000-8000-000000000001']::uuid[])), 'due_soon',
  'machine health shows A vencer for a due task');

-- Team Lead, append-only, MQTT dedupe.
select pg_temp.act_as('dddddddd-0000-4000-8000-0000000000aa');
select lives_ok($$select public.record_hours_reading('dddddddd-6666-4000-8000-000000000001', 33300)$$,
  'the Team Lead records hours on any machine');
select throws_ok($$update public.hour_readings set reading = 1 where machine_id = 'dddddddd-6666-4000-8000-000000000001'$$,
  '42501', null, 'readings cannot be changed');

reset role;
select is(private.current_machine_hours('dddddddd-6666-4000-8000-000000000001'), 33300.0::numeric,
  'current hours are the latest reading');
select throws_ok($$delete from public.hour_readings where machine_id = 'dddddddd-6666-4000-8000-000000000001'$$,
  '42501', null, 'readings cannot be deleted, even by the owner role');
insert into public.hour_readings (machine_id, reading, read_at, source, external_id)
values ('dddddddd-6666-4000-8000-000000000001', 33310, now(), 'mqtt', 'mqtt-msg-1');
select throws_ok($$insert into public.hour_readings (machine_id, reading, read_at, source, external_id)
  values ('dddddddd-6666-4000-8000-000000000001', 33310, now(), 'mqtt', 'mqtt-msg-1')$$,
  '23505', null, 'the same MQTT message counts once');

select * from finish();
rollback;
