-- Task notifications (ticket #95): assignment, «a vencer» and «em atraso» write their emails
-- once, to the right people, with the payload the templates render.
begin;

create extension if not exists pgtap with schema extensions;

select plan(13);

insert into auth.users (id, email, aud, role) values
  ('dededede-0000-4000-8000-0000000000aa', 'nt_tl@example.test', 'authenticated', 'authenticated'),
  ('dededede-0000-4000-8000-00000000000a', 'nt_a@example.test', 'authenticated', 'authenticated'),
  ('dededede-0000-4000-8000-00000000000b', 'nt_b@example.test', 'authenticated', 'authenticated'),
  ('dededede-0000-4000-8000-00000000000c', 'nt_c@example.test', 'authenticated', 'authenticated');
insert into public.profiles (id, full_name, email, work_id_hash, work_id_last4, role, is_active) values
  ('dededede-0000-4000-8000-0000000000aa', 'Team Lead NT', 'nt_tl@example.test', 'x', '1', 'team_lead', true),
  ('dededede-0000-4000-8000-00000000000a', 'Técnico A', 'nt_a@example.test', 'x', '2', 'tecnico', true),
  ('dededede-0000-4000-8000-00000000000b', 'Técnico B', 'nt_b@example.test', 'x', '3', 'tecnico', true),
  ('dededede-0000-4000-8000-00000000000c', 'Técnico C', 'nt_c@example.test', 'x', '4', 'tecnico', true);
insert into public.notification_prefs (profile_id, email_enabled)
values ('dededede-0000-4000-8000-00000000000b', false);

insert into public.sectors (id, name, position) values ('dededede-3333-4000-8000-000000000001', 'Teste NT', 98);
insert into public.working_areas (id, name, short_code, position)
values ('dededede-5555-4000-8000-000000000001', 'Área NT', 'NTA', 98);
insert into public.sector_areas (sector_id, working_area_id)
values ('dededede-3333-4000-8000-000000000001', 'dededede-5555-4000-8000-000000000001');
insert into public.machine_templates (id, sector_id, model_name)
values ('dededede-4444-4000-8000-000000000001', 'dededede-3333-4000-8000-000000000001', 'Modelo NT');
insert into public.plans (id, template_id, name, interval_days, interval_hours) values
  ('dededede-8888-4000-8000-000000000001', 'dededede-4444-4000-8000-000000000001', 'Limpeza NT', 30, null),
  ('dededede-8888-4000-8000-000000000002', 'dededede-4444-4000-8000-000000000001', 'Revisão NT', 90, null);
insert into public.machines (id, name, sector_id, working_area_id, template_id) values
  ('dededede-6666-4000-8000-000000000001', 'NT1', 'dededede-3333-4000-8000-000000000001',
   'dededede-5555-4000-8000-000000000001', 'dededede-4444-4000-8000-000000000001');

create function pg_temp.task(p_plan text) returns uuid language sql as $$
  select id from public.tasks
  where machine_id = 'dededede-6666-4000-8000-000000000001' and plan_id = p_plan::uuid
    and status in ('scheduled', 'due_soon', 'due', 'overdue');
$$;
-- Who auth.uid() is for the trigger, without changing role (tasks are written by functions).
create function pg_temp.as_actor(person text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.sent(p_event text, p_recipient text, p_plan text) returns integer language sql as $$
  select count(*)::integer from public.notifications
  where event = p_event and recipient_id = p_recipient::uuid
    and payload ->> 'taskId' = pg_temp.task(p_plan)::text;
$$;

-- Assignment
select pg_temp.as_actor('dededede-0000-4000-8000-0000000000aa');
update public.tasks set assigned_to = 'dededede-0000-4000-8000-00000000000a'
where id = pg_temp.task('dededede-8888-4000-8000-000000000001');

select is(pg_temp.sent('task_assigned', 'dededede-0000-4000-8000-00000000000a', 'dededede-8888-4000-8000-000000000001'), 1,
  'assigning a task queues N-01 for the assignee');
select is(
  (select payload - 'taskId' - 'dueAt' from public.notifications
   where event = 'task_assigned' and recipient_id = 'dededede-0000-4000-8000-00000000000a'),
  '{"title": "Limpeza NT", "machineLabel": "NTA · NT1", "intervalDays": 30, "intervalHours": null, "dueHours": null, "assignedBy": "Team Lead NT", "note": null}'::jsonb,
  'the payload has the task, machine with its area, interval and who assigned it');
select ok(
  (select (payload ->> 'dueAt') is not null from public.notifications
   where event = 'task_assigned' and recipient_id = 'dededede-0000-4000-8000-00000000000a'),
  'the payload carries the deadline');
select is(
  (select channel::text || '/' || status::text from public.notifications
   where event = 'task_assigned' and recipient_id = 'dededede-0000-4000-8000-00000000000a'),
  'email/queued', 'it is a queued email');

update public.tasks set assigned_to = null where id = pg_temp.task('dededede-8888-4000-8000-000000000001');
update public.tasks set assigned_to = 'dededede-0000-4000-8000-00000000000a'
where id = pg_temp.task('dededede-8888-4000-8000-000000000001');
select is(pg_temp.sent('task_assigned', 'dededede-0000-4000-8000-00000000000a', 'dededede-8888-4000-8000-000000000001'), 1,
  'assigning the same person again sends nothing new');

select pg_temp.as_actor('dededede-0000-4000-8000-00000000000c');
update public.tasks set assigned_to = 'dededede-0000-4000-8000-00000000000c'
where id = pg_temp.task('dededede-8888-4000-8000-000000000002');
select is(pg_temp.sent('task_assigned', 'dededede-0000-4000-8000-00000000000c', 'dededede-8888-4000-8000-000000000002'), 0,
  'no email when someone assigns a task to themselves');

select pg_temp.as_actor('dededede-0000-4000-8000-0000000000aa');
update public.tasks set assigned_to = 'dededede-0000-4000-8000-00000000000b'
where id = pg_temp.task('dededede-8888-4000-8000-000000000002');
select is(pg_temp.sent('task_assigned', 'dededede-0000-4000-8000-00000000000b', 'dededede-8888-4000-8000-000000000002'), 0,
  'no email to someone who turned email off');

-- A vencer
update public.tasks set status = 'due_soon' where id = pg_temp.task('dededede-8888-4000-8000-000000000001');
select is(pg_temp.sent('task_due_soon', 'dededede-0000-4000-8000-00000000000a', 'dededede-8888-4000-8000-000000000001'), 1,
  'entering «a vencer» queues an email for the assignee');
update public.tasks set status = 'scheduled' where id = pg_temp.task('dededede-8888-4000-8000-000000000001');
update public.tasks set status = 'due_soon' where id = pg_temp.task('dededede-8888-4000-8000-000000000001');
select is(pg_temp.sent('task_due_soon', 'dededede-0000-4000-8000-00000000000a', 'dededede-8888-4000-8000-000000000001'), 1,
  'the same task entering «a vencer» again sends nothing new');

-- Em atraso
update public.tasks set status = 'overdue' where id = pg_temp.task('dededede-8888-4000-8000-000000000001');
select is(pg_temp.sent('task_overdue', 'dededede-0000-4000-8000-00000000000a', 'dededede-8888-4000-8000-000000000001'), 1,
  '«em atraso» queues an email for the assignee');
select is(pg_temp.sent('task_overdue', 'dededede-0000-4000-8000-0000000000aa', 'dededede-8888-4000-8000-000000000001'), 1,
  'and a copy for the Team Lead');

update public.tasks set assigned_to = null where id = pg_temp.task('dededede-8888-4000-8000-000000000002');
update public.tasks set status = 'due_soon' where id = pg_temp.task('dededede-8888-4000-8000-000000000002');
update public.tasks set status = 'overdue' where id = pg_temp.task('dededede-8888-4000-8000-000000000002');
select is(
  (select count(*)::integer from public.notifications
   where event in ('task_due_soon', 'task_overdue')
     and payload ->> 'taskId' = pg_temp.task('dededede-8888-4000-8000-000000000002')::text
     and recipient_id <> 'dededede-0000-4000-8000-0000000000aa'
     and recipient_id in (select id from public.profiles where full_name like 'Técnico %')),
  0, 'an unassigned task emails no técnico');
select is(pg_temp.sent('task_overdue', 'dededede-0000-4000-8000-0000000000aa', 'dededede-8888-4000-8000-000000000002'), 1,
  'an unassigned overdue task still copies the Team Lead');

select * from finish();
rollback;
