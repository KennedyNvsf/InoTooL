-- Assignment and machine notes (ticket #111): who assigns, to whom, the note in N-01, unassigning,
-- and who reads and writes notes and reminders on a machine.
begin;

create extension if not exists pgtap with schema extensions;

select plan(20);

insert into auth.users (id, email, aud, role) values
  ('abab0000-0000-4000-8000-0000000000aa', 'an_tl@example.test', 'authenticated', 'authenticated'),
  ('abab0000-0000-4000-8000-00000000000a', 'an_a@example.test', 'authenticated', 'authenticated'),
  ('abab0000-0000-4000-8000-00000000000b', 'an_b@example.test', 'authenticated', 'authenticated'),
  ('abab0000-0000-4000-8000-00000000000c', 'an_c@example.test', 'authenticated', 'authenticated'),
  ('abab0000-0000-4000-8000-00000000000d', 'an_d@example.test', 'authenticated', 'authenticated');
insert into public.profiles (id, full_name, email, work_id_hash, work_id_last4, role, is_active) values
  ('abab0000-0000-4000-8000-0000000000aa', 'Team Lead AN', 'an_tl@example.test', 'x', '1', 'team_lead', true),
  ('abab0000-0000-4000-8000-00000000000a', 'Técnico com setor', 'an_a@example.test', 'x', '2', 'tecnico', true),
  ('abab0000-0000-4000-8000-00000000000b', 'Técnico sem setor', 'an_b@example.test', 'x', '3', 'tecnico', true),
  ('abab0000-0000-4000-8000-00000000000c', 'Consulta AN', 'an_c@example.test', 'x', '4', 'consulta', true),
  ('abab0000-0000-4000-8000-00000000000d', 'Técnico inativo', 'an_d@example.test', 'x', '5', 'tecnico', false);

insert into public.sectors (id, name, position) values ('abab0000-3333-4000-8000-000000000001', 'Teste AN', 96);
insert into public.sector_access (profile_id, sector_id) values
  ('abab0000-0000-4000-8000-00000000000a', 'abab0000-3333-4000-8000-000000000001'),
  ('abab0000-0000-4000-8000-00000000000d', 'abab0000-3333-4000-8000-000000000001');
insert into public.working_areas (id, name, short_code, position)
values ('abab0000-5555-4000-8000-000000000001', 'Área AN', 'ANA', 96);
insert into public.sector_areas (sector_id, working_area_id)
values ('abab0000-3333-4000-8000-000000000001', 'abab0000-5555-4000-8000-000000000001');
insert into public.machine_templates (id, sector_id, model_name)
values ('abab0000-4444-4000-8000-000000000001', 'abab0000-3333-4000-8000-000000000001', 'Modelo AN');
insert into public.plans (id, template_id, name, interval_days) values
  ('abab0000-8888-4000-8000-000000000001', 'abab0000-4444-4000-8000-000000000001', 'Limpeza AN', 30);
insert into public.machines (id, name, sector_id, working_area_id, template_id) values
  ('abab0000-6666-4000-8000-000000000001', 'AN1', 'abab0000-3333-4000-8000-000000000001',
   'abab0000-5555-4000-8000-000000000001', 'abab0000-4444-4000-8000-000000000001');

create function pg_temp.act_as(person uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end;
$$;
create temp table the_task as
  select id from public.tasks where machine_id = 'abab0000-6666-4000-8000-000000000001';
grant select on the_task to authenticated;

-- Who assigns
select pg_temp.act_as('abab0000-0000-4000-8000-00000000000a');
select throws_ok(
  $$select public.assign_task((select id from the_task), 'abab0000-0000-4000-8000-00000000000a')$$,
  '42501', null, 'a técnico cannot assign, not even to themselves');
select pg_temp.act_as('abab0000-0000-4000-8000-00000000000c');
select throws_ok(
  $$select public.assign_task((select id from the_task), 'abab0000-0000-4000-8000-00000000000a')$$,
  '42501', null, 'Consulta cannot assign');

-- To whom
select pg_temp.act_as('abab0000-0000-4000-8000-0000000000aa');
select throws_ok(
  $$select public.assign_task((select id from the_task), 'abab0000-0000-4000-8000-00000000000b')$$,
  '22023', 'assignee_not_allowed', 'not to a técnico without access to the sector');
select throws_ok(
  $$select public.assign_task((select id from the_task), 'abab0000-0000-4000-8000-00000000000d')$$,
  '22023', 'assignee_not_allowed', 'not to a deactivated técnico');
select throws_ok(
  $$select public.assign_task((select id from the_task), 'abab0000-0000-4000-8000-00000000000c')$$,
  '22023', 'assignee_not_allowed', 'not to Consulta');
select throws_ok(
  $$select public.assign_task((select id from the_task), 'abab0000-0000-4000-8000-00000000000a', repeat('x', 501))$$,
  '22023', 'note_too_long', 'a note up to 500 characters');

select lives_ok(
  $$select public.assign_task((select id from the_task), 'abab0000-0000-4000-8000-00000000000a',
    '  Verificar também o fuso 112.  ')$$,
  'a Team Lead assigns to a técnico with sector access, with a note');
reset role;
select is(
  (select assigned_to::text || '|' || assigned_by::text || '|' || assignment_note
   from public.tasks where id = (select id from the_task)),
  'abab0000-0000-4000-8000-00000000000a|abab0000-0000-4000-8000-0000000000aa|Verificar também o fuso 112.',
  'the task records who, by whom and the trimmed note');
select ok((select assigned_at is not null from public.tasks where id = (select id from the_task)),
  'and when');
select is(
  (select payload ->> 'note' || ' / ' || (payload ->> 'assignedBy') from public.notifications
   where event = 'task_assigned' and channel = 'email'
     and recipient_id = 'abab0000-0000-4000-8000-00000000000a'
     and payload ->> 'taskId' = (select id from the_task)::text),
  'Verificar também o fuso 112. / Team Lead AN', 'N-01 carries the note and who assigned it');

select pg_temp.act_as('abab0000-0000-4000-8000-0000000000aa');
select lives_ok($$select public.assign_task((select id from the_task), null)$$, 'unassigning');
reset role;
select is(
  (select row(assigned_to, assigned_by, assignment_note)::text from public.tasks
   where id = (select id from the_task)),
  '(,,)', 'clears who, by whom and the note');

update public.tasks set status = 'done', closed_at = now() where id = (select id from the_task);
select pg_temp.act_as('abab0000-0000-4000-8000-0000000000aa');
select throws_ok(
  $$select public.assign_task((select id from the_task), 'abab0000-0000-4000-8000-00000000000a')$$,
  '22023', 'task_closed', 'a closed task cannot be assigned');

-- Machine notes
select lives_ok(
  $$insert into public.machine_notes (machine_id, author_id, body, remind_at)
    values ('abab0000-6666-4000-8000-000000000001', 'abab0000-0000-4000-8000-0000000000aa',
            'Trocar correia na próxima paragem', now() + interval '7 days')$$,
  'a Team Lead adds a reminder');
select throws_ok(
  $$insert into public.machine_notes (machine_id, author_id, body)
    values ('abab0000-6666-4000-8000-000000000001', 'abab0000-0000-4000-8000-00000000000a', 'x')$$,
  '42501', null, 'not in someone else''s name');

select pg_temp.act_as('abab0000-0000-4000-8000-00000000000a');
select is((select count(*)::integer from public.machine_notes
           where machine_id = 'abab0000-6666-4000-8000-000000000001'), 1,
  'a técnico with sector access reads the machine''s notes');
select throws_ok(
  $$insert into public.machine_notes (machine_id, author_id, body)
    values ('abab0000-6666-4000-8000-000000000001', 'abab0000-0000-4000-8000-00000000000a', 'Nota')$$,
  '42501', null, 'but cannot write them (brief §3 [A])');

select pg_temp.act_as('abab0000-0000-4000-8000-00000000000b');
select is((select count(*)::integer from public.machine_notes
           where machine_id = 'abab0000-6666-4000-8000-000000000001'), 0,
  'a técnico outside the sector reads none');

select pg_temp.act_as('abab0000-0000-4000-8000-00000000000c');
select is((select count(*)::integer from public.machine_notes
           where machine_id = 'abab0000-6666-4000-8000-000000000001'), 1,
  'Consulta reads them');
update public.machine_notes set done_at = now()
where machine_id = 'abab0000-6666-4000-8000-000000000001';
reset role;
select is((select count(*)::integer from public.machine_notes
           where machine_id = 'abab0000-6666-4000-8000-000000000001' and done_at is not null), 0,
  'but cannot change them');

select * from finish();
rollback;
