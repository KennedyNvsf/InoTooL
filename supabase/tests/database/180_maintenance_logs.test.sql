-- Maintenance logs (ticket #87): who logs, idempotency, closing the task and opening the next
-- cycle, the counter reading, the offline conflict rule, corrections (24 h own, sector, Team
-- Lead) and who reads logs.
begin;

create extension if not exists pgtap with schema extensions;

select plan(26);

insert into auth.users (id, email, aud, role) values
  ('cdcdcdcd-0000-4000-8000-0000000000aa', 'lg_tl@example.test', 'authenticated', 'authenticated'),
  ('cdcdcdcd-0000-4000-8000-00000000000a', 'lg_a@example.test', 'authenticated', 'authenticated'),
  ('cdcdcdcd-0000-4000-8000-00000000000b', 'lg_b@example.test', 'authenticated', 'authenticated'),
  ('cdcdcdcd-0000-4000-8000-00000000000c', 'lg_c@example.test', 'authenticated', 'authenticated');
insert into public.profiles (id, full_name, email, work_id_hash, work_id_last4, role, is_active) values
  ('cdcdcdcd-0000-4000-8000-0000000000aa', 'Team Lead', 'lg_tl@example.test', 'x', '1', 'team_lead', true),
  ('cdcdcdcd-0000-4000-8000-00000000000a', 'Técnico com setor', 'lg_a@example.test', 'x', '2', 'tecnico', true),
  ('cdcdcdcd-0000-4000-8000-00000000000b', 'Técnico sem setor', 'lg_b@example.test', 'x', '3', 'tecnico', true),
  ('cdcdcdcd-0000-4000-8000-00000000000c', 'Consulta', 'lg_c@example.test', 'x', '4', 'consulta', true);

insert into public.sectors (id, name, position) values ('cdcdcdcd-3333-4000-8000-000000000001', 'Teste LG', 99);
insert into public.sector_access (profile_id, sector_id)
values ('cdcdcdcd-0000-4000-8000-00000000000a', 'cdcdcdcd-3333-4000-8000-000000000001');
insert into public.working_areas (id, name, short_code, position)
values ('cdcdcdcd-5555-4000-8000-000000000001', 'Área LG', 'LGA', 99);
insert into public.sector_areas (sector_id, working_area_id)
values ('cdcdcdcd-3333-4000-8000-000000000001', 'cdcdcdcd-5555-4000-8000-000000000001');
insert into public.machine_templates (id, sector_id, model_name)
values ('cdcdcdcd-4444-4000-8000-000000000001', 'cdcdcdcd-3333-4000-8000-000000000001', 'Modelo LG');
insert into public.template_versions (id, template_id, version, fields) values
  ('cdcdcdcd-7777-4000-8000-000000000001', 'cdcdcdcd-4444-4000-8000-000000000001', 1, '[]');
insert into public.plans (id, template_id, name, interval_days, interval_hours) values
  ('cdcdcdcd-8888-4000-8000-000000000001', 'cdcdcdcd-4444-4000-8000-000000000001', 'Limpeza', 30, 1000);
insert into public.machines (id, name, sector_id, working_area_id, template_id) values
  ('cdcdcdcd-6666-4000-8000-000000000001', 'LG1', 'cdcdcdcd-3333-4000-8000-000000000001',
   'cdcdcdcd-5555-4000-8000-000000000001', 'cdcdcdcd-4444-4000-8000-000000000001');
insert into public.hour_readings (machine_id, reading, read_at, source, recorded_by)
values ('cdcdcdcd-6666-4000-8000-000000000001', 5000, now() - interval '2 days', 'manual', 'cdcdcdcd-0000-4000-8000-0000000000aa');

create function pg_temp.act_as(person uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end;
$$;
create function pg_temp.open_task() returns uuid language sql as $$
  select id from public.tasks where machine_id = 'cdcdcdcd-6666-4000-8000-000000000001'
    and status in ('scheduled', 'due_soon', 'due', 'overdue');
$$;
create function pg_temp.log(p_id text, p_task uuid, p_hours numeric default null) returns text language sql as $$
  select format($f$select outcome from public.submit_log(%L, %L, 'cdcdcdcd-7777-4000-8000-000000000001',
    '{"limpo": true}', now() - interval '1 hour', 'Tudo bem', %L, 45)$f$, p_id, p_task, p_hours);
$$;

-- Created before any test runs, so every task id below is the open one at that moment.
create temp table first_task as select pg_temp.open_task() as id;
grant select on first_task to authenticated;

-- Who may log.
select pg_temp.act_as('cdcdcdcd-0000-4000-8000-00000000000c');
select throws_ok(pg_temp.log('cdcdcdcd-9999-4000-8000-000000000001', (select id from first_task)),
  '42501', null, 'Consulta cannot log');
select pg_temp.act_as('cdcdcdcd-0000-4000-8000-00000000000b');
select throws_ok(pg_temp.log('cdcdcdcd-9999-4000-8000-000000000001', (select id from first_task)),
  '42501', null, 'a técnico without the sector or the task cannot log');
select throws_ok($$select public.submit_log('cdcdcdcd-9999-4000-8000-000000000001', 'cdcdcdcd-0000-4000-8000-000000000000',
  'cdcdcdcd-7777-4000-8000-000000000001', '{}', now())$$, 'P0002', null, 'an unknown task is refused');

-- A técnico with the sector logs: the task closes and the next cycle opens.
select pg_temp.act_as('cdcdcdcd-0000-4000-8000-00000000000a');
select throws_ok($$select public.submit_log('cdcdcdcd-9999-4000-8000-000000000001', (select id from first_task),
  'cdcdcdcd-7777-4000-8000-000000000001', '{}', now() + interval '1 day')$$,
  '22007', 'recorded_in_future', 'a log in the future is refused');
select throws_ok(pg_temp.log('cdcdcdcd-9999-4000-8000-000000000001', (select id from first_task), 4000),
  '23514', null, 'a counter below the latest reading is refused');
select is((select outcome from public.submit_log('cdcdcdcd-9999-4000-8000-000000000001', (select id from first_task),
  'cdcdcdcd-7777-4000-8000-000000000001', '{"limpo": true}', now() - interval '1 hour', 'Tudo bem', 5200, 45)),
  'saved', 'a técnico with the sector saves a log');
reset role;
select is((select status::text from public.tasks where id = (select id from first_task)), 'done', 'the task is done');
select is((select done_log_id from public.tasks where id = (select id from first_task)),
  'cdcdcdcd-9999-4000-8000-000000000001'::uuid, 'the task points at its log');
select isnt(pg_temp.open_task(), (select id from first_task), 'the next cycle is open');
select is((select cycle_start_hours from public.tasks where id = pg_temp.open_task()), 5200.0,
  'the next cycle starts at the logged counter');
select is((select count(*)::int from public.hour_readings where log_id = 'cdcdcdcd-9999-4000-8000-000000000001'), 1,
  'the counter reading is stored with the log');

-- Idempotency.
select pg_temp.act_as('cdcdcdcd-0000-4000-8000-00000000000a');
select is((select outcome from public.submit_log('cdcdcdcd-9999-4000-8000-000000000001', (select id from first_task),
  'cdcdcdcd-7777-4000-8000-000000000001', '{"limpo": true}', now() - interval '1 hour')),
  'duplicate', 'the same log id again is a duplicate');
reset role;
select is((select count(*)::int from public.maintenance_logs where machine_id = 'cdcdcdcd-6666-4000-8000-000000000001'), 1,
  'and is saved once');

-- Offline conflict: a second log for the closed task is kept as extra.
select pg_temp.act_as('cdcdcdcd-0000-4000-8000-0000000000aa');
select is((select outcome from public.submit_log('cdcdcdcd-9999-4000-8000-000000000002', (select id from first_task),
  'cdcdcdcd-7777-4000-8000-000000000001', '{}', now() - interval '30 minutes')),
  'extra', 'a log for a task already done is kept as extra');
select throws_ok($$select public.submit_log('cdcdcdcd-9999-4000-8000-000000000003', (select id from first_task),
  'cdcdcdcd-7777-4000-8000-000000000999', '{}', now())$$, '22023', 'template_version_mismatch', 'only the machine''s template versions are accepted');
reset role;
select is((select is_extra from public.maintenance_logs where id = 'cdcdcdcd-9999-4000-8000-000000000002'), true,
  'and flagged for review');
select is((select count(*)::int from public.tasks where machine_id = 'cdcdcdcd-6666-4000-8000-000000000001'
  and status in ('scheduled', 'due_soon', 'due', 'overdue')), 1, 'it opens no second cycle');

-- Reading logs.
select pg_temp.act_as('cdcdcdcd-0000-4000-8000-00000000000b');
select is((select count(*)::int from public.maintenance_logs where machine_id = 'cdcdcdcd-6666-4000-8000-000000000001'), 0,
  'a técnico outside the sector reads none');
select pg_temp.act_as('cdcdcdcd-0000-4000-8000-00000000000c');
select is((select count(*)::int from public.maintenance_logs where machine_id = 'cdcdcdcd-6666-4000-8000-000000000001'), 2,
  'Consulta reads all');
select ok(not has_table_privilege('authenticated', 'public.maintenance_logs', 'insert'),
  'logs are only written through the functions');

-- Corrections.
select throws_ok($$select public.correct_log('cdcdcdcd-9999-4000-8000-000000000001', '{"limpo": false}', 'Engano')$$,
  '42501', null, 'Consulta cannot correct');
select pg_temp.act_as('cdcdcdcd-0000-4000-8000-00000000000b');
select throws_ok($$select public.correct_log('cdcdcdcd-9999-4000-8000-000000000001', '{"limpo": false}', 'Engano')$$,
  '42501', null, 'a técnico outside the sector cannot correct');
select pg_temp.act_as('cdcdcdcd-0000-4000-8000-00000000000a');
select throws_ok($$select public.correct_log('cdcdcdcd-9999-4000-8000-000000000001', '{"limpo": false}', ' ')$$,
  '22023', 'reason_required', 'a correction needs a reason');
select lives_ok($$select public.correct_log('cdcdcdcd-9999-4000-8000-000000000001', '{"limpo": false}',
  'Esqueci-me de um ponto', 'Revisto', 50)$$, 'the author corrects with a reason');
reset role;
select is((select "values" ->> 'limpo' from public.maintenance_logs where id = 'cdcdcdcd-9999-4000-8000-000000000001'), 'false',
  'the log has the new values');
select is((select previous_values ->> 'limpo' from public.log_revisions where log_id = 'cdcdcdcd-9999-4000-8000-000000000001'), 'true',
  'the revision keeps the previous values');

select * from finish();
rollback;
