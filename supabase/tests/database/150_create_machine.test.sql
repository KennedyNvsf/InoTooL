-- Add machine (ticket #62): only the Team Lead; machine, first reading and first tasks in one
-- transaction; duplicate names and areas outside the sector refused; plans start today or from
-- the last maintenance given per plan.
begin;

create extension if not exists pgtap with schema extensions;

select plan(22);

insert into auth.users (id, email, aud, role) values
  ('eeeeeeee-0000-4000-8000-0000000000aa', 'cm_tl@example.test', 'authenticated', 'authenticated'),
  ('eeeeeeee-0000-4000-8000-00000000000a', 'cm_a@example.test', 'authenticated', 'authenticated'),
  ('eeeeeeee-0000-4000-8000-00000000000c', 'cm_c@example.test', 'authenticated', 'authenticated');

insert into public.profiles (id, full_name, email, work_id_hash, work_id_last4, role, is_active) values
  ('eeeeeeee-0000-4000-8000-0000000000aa', 'Team Lead', 'cm_tl@example.test', 'x', '1', 'team_lead', true),
  ('eeeeeeee-0000-4000-8000-00000000000a', 'Técnico', 'cm_a@example.test', 'x', '2', 'tecnico', true),
  ('eeeeeeee-0000-4000-8000-00000000000c', 'Consulta', 'cm_c@example.test', 'x', '3', 'consulta', true);

insert into public.sectors (id, name, position) values
  ('eeeeeeee-3333-4000-8000-000000000001', 'Teste CM', 95),
  ('eeeeeeee-3333-4000-8000-000000000002', 'Teste CM 2', 96);
insert into public.sector_access (profile_id, sector_id)
values ('eeeeeeee-0000-4000-8000-00000000000a', 'eeeeeeee-3333-4000-8000-000000000001');
insert into public.working_areas (id, name, short_code, position) values
  ('eeeeeeee-5555-4000-8000-000000000001', 'Área CM', 'CMA', 95),
  ('eeeeeeee-5555-4000-8000-000000000002', 'Área CM 2', 'CMB', 96);
insert into public.sector_areas (sector_id, working_area_id) values
  ('eeeeeeee-3333-4000-8000-000000000001', 'eeeeeeee-5555-4000-8000-000000000001'),
  ('eeeeeeee-3333-4000-8000-000000000002', 'eeeeeeee-5555-4000-8000-000000000002');
insert into public.machine_templates (id, sector_id, model_name) values
  ('eeeeeeee-4444-4000-8000-000000000001', 'eeeeeeee-3333-4000-8000-000000000001', 'Modelo CM'),
  ('eeeeeeee-4444-4000-8000-000000000002', 'eeeeeeee-3333-4000-8000-000000000001', 'Modelo CM dias');
insert into public.plans (id, template_id, name, interval_days, interval_hours, warn_days, warn_hours) values
  ('eeeeeeee-8888-4000-8000-000000000001', 'eeeeeeee-4444-4000-8000-000000000001', 'Ambos', 90, 1500, 7, 100),
  ('eeeeeeee-8888-4000-8000-000000000002', 'eeeeeeee-4444-4000-8000-000000000001', 'Dias', 30, null, 3, null),
  ('eeeeeeee-8888-4000-8000-000000000003', 'eeeeeeee-4444-4000-8000-000000000002', 'Só dias', 60, null, null, null);

create function pg_temp.act_as(person uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end;
$$;

-- Who can add.
select pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000a');
select throws_ok($$select public.create_machine('eeeeeeee-3333-4000-8000-000000000001',
  'eeeeeeee-5555-4000-8000-000000000001', 'eeeeeeee-4444-4000-8000-000000000001', 'Cont9', 12480)$$,
  '42501', null, 'a técnico cannot add a machine, even in a granted sector');
select pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000c');
select throws_ok($$select public.create_machine('eeeeeeee-3333-4000-8000-000000000001',
  'eeeeeeee-5555-4000-8000-000000000001', 'eeeeeeee-4444-4000-8000-000000000001', 'Cont9', 12480)$$,
  '42501', null, 'Consulta cannot add a machine');

-- Plans start today.
select pg_temp.act_as('eeeeeeee-0000-4000-8000-0000000000aa');
select lives_ok($$select public.create_machine('eeeeeeee-3333-4000-8000-000000000001',
  'eeeeeeee-5555-4000-8000-000000000001', 'eeeeeeee-4444-4000-8000-000000000001', '  Cont9  ', 12480)$$,
  'the Team Lead adds a machine');
reset role;

select is((select name from public.machines where working_area_id = 'eeeeeeee-5555-4000-8000-000000000001'),
  'Cont9', 'the name is trimmed');
select is((select created_by from public.machines where name = 'Cont9'),
  'eeeeeeee-0000-4000-8000-0000000000aa'::uuid, 'the machine records who added it');
select is((select reading from public.hour_readings r join public.machines m on m.id = r.machine_id where m.name = 'Cont9'),
  12480.0, 'the starting counter is the first reading');
select is((select count(*)::int from public.tasks t join public.machines m on m.id = t.machine_id
  where m.name = 'Cont9' and t.status in ('scheduled', 'due_soon', 'due', 'overdue')),
  2, 'one open task per active plan of the model');
select is((select due_at from public.tasks where plan_id = 'eeeeeeee-8888-4000-8000-000000000001'
  and machine_id = (select id from public.machines where name = 'Cont9')),
  private.lisbon_wall_time(private.lisbon_date(now()) + 90), 'the day interval runs from today');
select is((select due_hours from public.tasks where plan_id = 'eeeeeeee-8888-4000-8000-000000000001'
  and machine_id = (select id from public.machines where name = 'Cont9')),
  13980.0, 'the hour interval runs from the starting counter');
select is((select status::text from public.tasks where plan_id = 'eeeeeeee-8888-4000-8000-000000000002'
  and machine_id = (select id from public.machines where name = 'Cont9')),
  'scheduled', 'a new machine starts Em dia');

-- Refusals.
select pg_temp.act_as('eeeeeeee-0000-4000-8000-0000000000aa');
select throws_ok($$select public.create_machine('eeeeeeee-3333-4000-8000-000000000001',
  'eeeeeeee-5555-4000-8000-000000000001', 'eeeeeeee-4444-4000-8000-000000000001', 'Cont9', 100)$$,
  '23505', null, 'a name already used in the area is refused');
select throws_ok($$select public.create_machine('eeeeeeee-3333-4000-8000-000000000001',
  'eeeeeeee-5555-4000-8000-000000000002', 'eeeeeeee-4444-4000-8000-000000000001', 'Cont10', 100)$$,
  '23503', null, 'an area not linked to the sector is refused');
select throws_ok($$select public.create_machine('eeeeeeee-3333-4000-8000-000000000002',
  'eeeeeeee-5555-4000-8000-000000000002', 'eeeeeeee-4444-4000-8000-000000000001', 'Cont10', 100)$$,
  '23503', null, 'a model from another sector is refused');
select throws_ok($$select public.create_machine('eeeeeeee-3333-4000-8000-000000000001',
  'eeeeeeee-5555-4000-8000-000000000001', 'eeeeeeee-4444-4000-8000-000000000001', 'Cont10')$$,
  '22023', 'hours_required', 'a model with hour-based plans needs the starting counter');
select throws_ok($$select public.create_machine('eeeeeeee-3333-4000-8000-000000000001',
  'eeeeeeee-5555-4000-8000-000000000001', 'eeeeeeee-4444-4000-8000-000000000001', '   ', 100)$$,
  '22023', 'invalid_name', 'a blank name is refused');

-- No counter needed when the model has only day-based plans.
select lives_ok($$select public.create_machine('eeeeeeee-3333-4000-8000-000000000001',
  'eeeeeeee-5555-4000-8000-000000000001', 'eeeeeeee-4444-4000-8000-000000000002', 'Lam9')$$,
  'a day-only model needs no counter');
select is((select due_at from public.tasks where plan_id = 'eeeeeeee-8888-4000-8000-000000000003'),
  private.lisbon_wall_time(private.lisbon_date(now()) + 60), 'its task is scheduled without a reading');

-- Last maintenance per plan.
select throws_ok(format($$select public.create_machine('eeeeeeee-3333-4000-8000-000000000001',
  'eeeeeeee-5555-4000-8000-000000000001', 'eeeeeeee-4444-4000-8000-000000000001', 'Cont11', 5000,
  '[{"plan_id": "eeeeeeee-8888-4000-8000-000000000001", "last_date": "%s", "last_hours": 4000}]')$$,
  private.lisbon_date(now()) - 10),
  '22023', 'missing_start', 'every plan needs its last maintenance once one is given');
select throws_ok(format($$select public.create_machine('eeeeeeee-3333-4000-8000-000000000001',
  'eeeeeeee-5555-4000-8000-000000000001', 'eeeeeeee-4444-4000-8000-000000000001', 'Cont11', 5000,
  '[{"plan_id": "eeeeeeee-8888-4000-8000-000000000001", "last_date": "%s", "last_hours": 4000},
    {"plan_id": "eeeeeeee-8888-4000-8000-000000000002", "last_date": "%s"}]')$$,
  private.lisbon_date(now()) - 10, private.lisbon_date(now()) + 1),
  '22023', 'start_in_future', 'a last maintenance in the future is refused');
select throws_ok(format($$select public.create_machine('eeeeeeee-3333-4000-8000-000000000001',
  'eeeeeeee-5555-4000-8000-000000000001', 'eeeeeeee-4444-4000-8000-000000000001', 'Cont11', 5000,
  '[{"plan_id": "eeeeeeee-8888-4000-8000-000000000001", "last_date": "%s", "last_hours": 6000},
    {"plan_id": "eeeeeeee-8888-4000-8000-000000000002", "last_date": "%s"}]')$$,
  private.lisbon_date(now()) - 10, private.lisbon_date(now()) - 10),
  '22023', 'start_above_hours', 'a last maintenance above the current counter is refused');
select lives_ok(format($$select public.create_machine('eeeeeeee-3333-4000-8000-000000000001',
  'eeeeeeee-5555-4000-8000-000000000001', 'eeeeeeee-4444-4000-8000-000000000001', 'Cont11', 5000,
  '[{"plan_id": "eeeeeeee-8888-4000-8000-000000000001", "last_date": "%s", "last_hours": 4000},
    {"plan_id": "eeeeeeee-8888-4000-8000-000000000002", "last_date": "%s"}]')$$,
  private.lisbon_date(now()) - 10, private.lisbon_date(now()) - 28),
  'the Team Lead gives each plan its last maintenance');
reset role;
select is((select array[extract(epoch from due_at)::bigint, due_hours::bigint] from public.tasks
  where plan_id = 'eeeeeeee-8888-4000-8000-000000000001'
    and machine_id = (select id from public.machines where name = 'Cont11')),
  array[extract(epoch from private.lisbon_wall_time(private.lisbon_date(now()) + 80))::bigint, 5500::bigint],
  'deadlines run from the last maintenance: 90 days after 10 days ago, 1500 h after 4000 h');

select * from finish();
rollback;
