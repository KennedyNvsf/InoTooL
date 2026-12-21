-- Scheduling engine and health (ticket #57): Lisbon day maths, status rules, cycles opened and
-- closed, plan changes, machine and plan (de)activation, task RLS and the health function.
begin;

create extension if not exists pgtap with schema extensions;

select plan(36);

-- complete_task gets stand-in log ids here; maintenance logs have their own test (180).
set constraints public.tasks_done_log_fkey deferred;

insert into auth.users (id, email, aud, role) values
  ('cccccccc-0000-4000-8000-0000000000aa', 'sc_tl@example.test', 'authenticated', 'authenticated'),
  ('cccccccc-0000-4000-8000-00000000000a', 'sc_a@example.test', 'authenticated', 'authenticated'),
  ('cccccccc-0000-4000-8000-00000000000b', 'sc_b@example.test', 'authenticated', 'authenticated'),
  ('cccccccc-0000-4000-8000-00000000000c', 'sc_c@example.test', 'authenticated', 'authenticated'),
  ('cccccccc-0000-4000-8000-00000000000d', 'sc_d@example.test', 'authenticated', 'authenticated');

insert into public.profiles (id, full_name, email, work_id_hash, work_id_last4, role, is_active) values
  ('cccccccc-0000-4000-8000-0000000000aa', 'Team Lead', 'sc_tl@example.test', 'x', '1', 'team_lead', true),
  ('cccccccc-0000-4000-8000-00000000000a', 'Técnico com setor', 'sc_a@example.test', 'x', '2', 'tecnico', true),
  ('cccccccc-0000-4000-8000-00000000000b', 'Técnico sem setor', 'sc_b@example.test', 'x', '3', 'tecnico', true),
  ('cccccccc-0000-4000-8000-00000000000c', 'Consulta', 'sc_c@example.test', 'x', '4', 'consulta', true),
  ('cccccccc-0000-4000-8000-00000000000d', 'Desativado', 'sc_d@example.test', 'x', '5', 'team_lead', false);

insert into public.sectors (id, name, position) values ('cccccccc-3333-4000-8000-000000000001', 'Teste SC', 93);
insert into public.sector_access (profile_id, sector_id)
values ('cccccccc-0000-4000-8000-00000000000a', 'cccccccc-3333-4000-8000-000000000001');
insert into public.working_areas (id, name, short_code, position)
values ('cccccccc-5555-4000-8000-000000000001', 'Área SC', 'SCA', 93);
insert into public.sector_areas (sector_id, working_area_id)
values ('cccccccc-3333-4000-8000-000000000001', 'cccccccc-5555-4000-8000-000000000001');
insert into public.machine_templates (id, sector_id, model_name) values
  ('cccccccc-4444-4000-8000-000000000001', 'cccccccc-3333-4000-8000-000000000001', 'Modelo SC'),
  ('cccccccc-4444-4000-8000-000000000002', 'cccccccc-3333-4000-8000-000000000001', 'Modelo SC sem planos');

-- ── Lisbon day maths ─────────────────────────────────────────────────────────
select is(private.lisbon_wall_time('2027-02-09'), '2027-02-09T00:00:00Z'::timestamptz, 'winter midnight is UTC midnight');
select is(private.lisbon_wall_time('2027-07-01'), '2027-06-30T23:00:00Z'::timestamptz, 'summer midnight is 23:00 UTC the day before');
select is(private.lisbon_wall_time('2027-03-29'), '2027-03-28T23:00:00Z'::timestamptz, 'the day after the spring change is summer time');
select is(private.lisbon_date('2027-07-01T23:30:00Z'), '2027-07-02'::date, 'late summer evening UTC is already the next Lisbon day');
select is(private.overdue_from('2027-06-30T23:00:00Z'), '2027-07-02T05:00:00Z'::timestamptz, 'overdue from 06:00 Lisbon next morning (summer)');
select is(private.overdue_from('2027-02-09T00:00:00Z'), '2027-02-10T06:00:00Z'::timestamptz, 'overdue from 06:00 Lisbon next morning (winter)');

-- ── Status rules ─────────────────────────────────────────────────────────────
select is(private.task_status('2027-07-01T12:00Z', '2027-07-14T23:00Z', '2027-07-07T23:00Z', null, null, null, null),
  'scheduled', 'days: before the warning');
select is(private.task_status('2027-07-08T08:00Z', '2027-07-14T23:00Z', '2027-07-07T23:00Z', null, null, null, null),
  'due_soon', 'days: inside the warning window');
select is(private.task_status('2027-07-16T04:59Z', '2027-07-14T23:00Z', '2027-07-07T23:00Z', null, null, null, null),
  'due', 'days: still due just before 06:00 next morning');
select is(private.task_status('2027-07-16T05:00Z', '2027-07-14T23:00Z', '2027-07-07T23:00Z', null, null, null, null),
  'overdue', 'days: overdue from 06:00 Lisbon next morning');
select is(private.task_status('2027-02-01T10:00Z', null, null, 33250, 33100, 33120, null),
  'due_soon', 'hours: inside the warning');
select is(private.task_status('2027-02-01T10:00Z', null, null, 33250, 33100, 33250, null),
  'due', 'hours: reached');
select is(private.task_status('2027-02-02T06:00Z', null, null, 33250, 33100, 33400, '2027-02-01T10:00Z'),
  'overdue', 'hours: overdue the morning after they were reached');
select is(private.task_status('2027-07-01T12:00Z', '2027-07-14T23:00Z', '2027-07-07T23:00Z', 33250, 33100, 33260, null),
  'due', 'both: hours reached first decides');

-- ── Cycles ───────────────────────────────────────────────────────────────────
-- An inactive plan so the cycle can be opened by hand at a fixed time.
insert into public.plans (id, template_id, name, interval_days, warn_days, is_active)
values ('cccccccc-8888-4000-8000-000000000001', 'cccccccc-4444-4000-8000-000000000001', 'Mensal', 30, 7, false);
insert into public.machines (id, name, sector_id, working_area_id, template_id) values
  ('cccccccc-6666-4000-8000-000000000001', 'Cont1', 'cccccccc-3333-4000-8000-000000000001',
   'cccccccc-5555-4000-8000-000000000001', 'cccccccc-4444-4000-8000-000000000001');

select is((select count(*)::int from public.tasks where machine_id = 'cccccccc-6666-4000-8000-000000000001'), 0,
  'an inactive plan opens no task');

select isnt(private.open_cycle('cccccccc-6666-4000-8000-000000000001', 'cccccccc-8888-4000-8000-000000000001',
  '2026-01-10T10:00:00Z'), null, 'a cycle opens');
select results_eq(
  $$select due_at, warn_at from public.tasks where machine_id = 'cccccccc-6666-4000-8000-000000000001' and status <> 'cancelled'$$,
  $$values ('2026-02-09T00:00:00Z'::timestamptz, '2026-02-02T00:00:00Z'::timestamptz)$$,
  'due on the Lisbon date plus 30 days, warning 7 days before');
select is(private.open_cycle('cccccccc-6666-4000-8000-000000000001', 'cccccccc-8888-4000-8000-000000000001', now()),
  (select id from public.tasks where machine_id = 'cccccccc-6666-4000-8000-000000000001' and status not in ('done', 'cancelled')),
  'opening again returns the open task');
select is((select count(*)::int from public.tasks where machine_id = 'cccccccc-6666-4000-8000-000000000001'), 1,
  'one open task per machine and plan');
select is((select status from public.tasks where machine_id = 'cccccccc-6666-4000-8000-000000000001'), 'overdue',
  'a cycle that fell due in the past is overdue now');

-- Plan change recalculates from the same cycle start.
update public.plans set interval_days = 60 where id = 'cccccccc-8888-4000-8000-000000000001';
select is((select due_at from public.tasks where machine_id = 'cccccccc-6666-4000-8000-000000000001'),
  '2026-02-09T00:00:00Z'::timestamptz, 'an inactive plan''s change leaves tasks alone');

-- Complete the task: next cycle starts at the recorded time.
select is(private.complete_task(
  (select id from public.tasks where machine_id = 'cccccccc-6666-4000-8000-000000000001'),
  gen_random_uuid(), '2026-02-08T15:00:00Z'), null::uuid, 'completing under an inactive plan opens no next cycle');
select is((select status from public.tasks where machine_id = 'cccccccc-6666-4000-8000-000000000001' and cycle_start_at = '2026-01-10T10:00:00Z'),
  'done', 'the completed task is done');
select is((select count(*)::int from public.tasks where machine_id = 'cccccccc-6666-4000-8000-000000000001' and status not in ('done', 'cancelled')), 0,
  'no next cycle while the plan is inactive');

-- Activating the plan opens a cycle now; changing the interval moves the due date.
update public.plans set is_active = true where id = 'cccccccc-8888-4000-8000-000000000001';
select is((select count(*)::int from public.tasks where machine_id = 'cccccccc-6666-4000-8000-000000000001' and status = 'scheduled'), 1,
  'activating a plan opens a cycle');
update public.plans set interval_days = 10, warn_days = null where id = 'cccccccc-8888-4000-8000-000000000001';
select is((select due_at from public.tasks where machine_id = 'cccccccc-6666-4000-8000-000000000001' and status not in ('done', 'cancelled')),
  private.lisbon_wall_time(private.lisbon_date(now()) + 10), 'a plan change recalculates the open task');
select throws_ok($$update public.plans set template_id = 'cccccccc-4444-4000-8000-000000000002' where id = 'cccccccc-8888-4000-8000-000000000001'$$,
  '22023', null, 'a plan cannot move templates');

-- New machine on the template gets the plan; deactivating cancels; deactivating the plan cancels.
insert into public.machines (id, name, sector_id, working_area_id, template_id) values
  ('cccccccc-6666-4000-8000-000000000002', 'Cont2', 'cccccccc-3333-4000-8000-000000000001',
   'cccccccc-5555-4000-8000-000000000001', 'cccccccc-4444-4000-8000-000000000001');
select is((select count(*)::int from public.tasks where machine_id = 'cccccccc-6666-4000-8000-000000000002' and status = 'scheduled'), 1,
  'a new machine gets a task for each active plan');
update public.machines set is_active = false where id = 'cccccccc-6666-4000-8000-000000000002';
select is((select status from public.tasks where machine_id = 'cccccccc-6666-4000-8000-000000000002'), 'cancelled',
  'deactivating a machine cancels its open tasks');
update public.plans set is_active = false where id = 'cccccccc-8888-4000-8000-000000000001';
select is((select count(*)::int from public.tasks where plan_id = 'cccccccc-8888-4000-8000-000000000001' and status not in ('done', 'cancelled')), 0,
  'deactivating a plan cancels its open tasks');
update public.plans set is_active = true where id = 'cccccccc-8888-4000-8000-000000000001';

-- A machine on a template with no plans.
insert into public.machines (id, name, sector_id, working_area_id, template_id) values
  ('cccccccc-6666-4000-8000-000000000003', 'Cont3', 'cccccccc-3333-4000-8000-000000000001',
   'cccccccc-5555-4000-8000-000000000001', 'cccccccc-4444-4000-8000-000000000002');

-- ── RLS and health ───────────────────────────────────────────────────────────
create function pg_temp.act_as(person uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end;
$$;

select pg_temp.act_as('cccccccc-0000-4000-8000-00000000000a');
select ok((select count(*) from public.tasks where machine_id = 'cccccccc-6666-4000-8000-000000000001') > 0,
  'a técnico reads tasks in a granted sector');
select throws_ok($$update public.tasks set status = 'done' where machine_id = 'cccccccc-6666-4000-8000-000000000001'$$,
  '42501', null, 'a técnico cannot write tasks');

select pg_temp.act_as('cccccccc-0000-4000-8000-00000000000b');
select is((select count(*)::int from public.tasks where machine_id = 'cccccccc-6666-4000-8000-000000000001'), 0,
  'a técnico without the sector reads none of its tasks');
select results_eq(
  $$select health from public.machine_health(array['cccccccc-6666-4000-8000-000000000001', 'cccccccc-6666-4000-8000-000000000003']::uuid[]) order by machine_id$$,
  $$values ('ok'), ('no_plan')$$,
  'everyone active reads health: Em dia, and Sem plano for a machine with no plan');

select pg_temp.act_as('cccccccc-0000-4000-8000-00000000000c');
select ok((select count(*) from public.tasks where machine_id = 'cccccccc-6666-4000-8000-000000000001') > 0,
  'Consulta reads all tasks');

select pg_temp.act_as('cccccccc-0000-4000-8000-00000000000d');
select is((select count(*)::int from public.machine_health()), 0, 'a deactivated person reads no health');

select * from finish();
rollback;
