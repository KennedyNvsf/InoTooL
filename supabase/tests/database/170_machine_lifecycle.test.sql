-- Archive, restore and delete machines (ticket #79): Team Lead only; archive cancels open tasks
-- and keeps history; an archived machine frees its name; restore reopens cycles; delete only
-- without maintenance history; readings stay append-only otherwise.
begin;

create extension if not exists pgtap with schema extensions;

select plan(22);

insert into auth.users (id, email, aud, role) values
  ('abababab-0000-4000-8000-0000000000aa', 'ml_tl@example.test', 'authenticated', 'authenticated'),
  ('abababab-0000-4000-8000-00000000000a', 'ml_a@example.test', 'authenticated', 'authenticated');
insert into public.profiles (id, full_name, email, work_id_hash, work_id_last4, role, is_active) values
  ('abababab-0000-4000-8000-0000000000aa', 'Team Lead', 'ml_tl@example.test', 'x', '1', 'team_lead', true),
  ('abababab-0000-4000-8000-00000000000a', 'Técnico', 'ml_a@example.test', 'x', '2', 'tecnico', true);

insert into public.sectors (id, name, position) values ('abababab-3333-4000-8000-000000000001', 'Teste ML', 98);
insert into public.sector_access (profile_id, sector_id)
values ('abababab-0000-4000-8000-00000000000a', 'abababab-3333-4000-8000-000000000001');
insert into public.working_areas (id, name, short_code, position)
values ('abababab-5555-4000-8000-000000000001', 'Área ML', 'MLA', 98);
insert into public.sector_areas (sector_id, working_area_id)
values ('abababab-3333-4000-8000-000000000001', 'abababab-5555-4000-8000-000000000001');
insert into public.machine_templates (id, sector_id, model_name)
values ('abababab-4444-4000-8000-000000000001', 'abababab-3333-4000-8000-000000000001', 'Modelo ML');
insert into public.plans (template_id, name, interval_days, interval_hours) values
  ('abababab-4444-4000-8000-000000000001', 'Ambos', 90, 1500),
  ('abababab-4444-4000-8000-000000000001', 'Dias', 30, null);

create function pg_temp.act_as(person uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end;
$$;

-- Both ML1s are created in one transaction (same created_at), so pick by state, not by time.
create function pg_temp.machine(p_name text, p_active boolean default true) returns uuid language sql as $$
  select id from public.machines where working_area_id = 'abababab-5555-4000-8000-000000000001'
    and name = p_name and is_active = p_active;
$$;

select pg_temp.act_as('abababab-0000-4000-8000-0000000000aa');
do $$ begin
  perform public.create_machine('abababab-3333-4000-8000-000000000001',
    'abababab-5555-4000-8000-000000000001', 'abababab-4444-4000-8000-000000000001', 'ML1', 1000);
end $$;
reset role;

-- Who may archive.
select pg_temp.act_as('abababab-0000-4000-8000-00000000000a');
select throws_ok(format('select public.archive_machine(%L)', pg_temp.machine('ML1')),
  '42501', null, 'a técnico cannot archive a machine');
select is(public.can_delete_machine(pg_temp.machine('ML1')), false, 'a técnico is never offered delete');

-- Archive.
select pg_temp.act_as('abababab-0000-4000-8000-0000000000aa');
select lives_ok(format('select public.archive_machine(%L)', pg_temp.machine('ML1')), 'the Team Lead archives a machine');
reset role;
select is((select is_active from public.machines where id = pg_temp.machine('ML1', false)), false, 'it leaves the floor');
select ok((select archived_at is not null from public.machines where id = pg_temp.machine('ML1', false)), 'it records when');
select is((select archived_by from public.machines where id = pg_temp.machine('ML1', false)),
  'abababab-0000-4000-8000-0000000000aa'::uuid, 'and who archived it');
select is((select count(*)::int from public.tasks where machine_id = pg_temp.machine('ML1', false)
  and status in ('scheduled', 'due_soon', 'due', 'overdue')), 0, 'its open tasks are cancelled');
select is((select count(*)::int from public.hour_readings where machine_id = pg_temp.machine('ML1', false)), 1,
  'its readings stay');
select pg_temp.act_as('abababab-0000-4000-8000-0000000000aa');
select throws_ok(format('select public.archive_machine(%L)', pg_temp.machine('ML1', false)),
  'P0002', null, 'an archived machine cannot be archived again');

-- The name is free; restoring while it's taken is refused.
select lives_ok($$select public.create_machine('abababab-3333-4000-8000-000000000001',
  'abababab-5555-4000-8000-000000000001', 'abababab-4444-4000-8000-000000000001', 'ML1', 50)$$,
  'an archived machine frees its name in the area');
select throws_ok(format('select public.restore_machine(%L)', pg_temp.machine('ML1', false)),
  '23505', null, 'restoring is refused while the name is taken');

-- Delete: allowed for a machine without maintenance; removes its tasks and readings.
select is(public.can_delete_machine(pg_temp.machine('ML1')), true, 'a fresh machine may be deleted');
select lives_ok(format('select public.delete_machine(%L)', pg_temp.machine('ML1')), 'the Team Lead deletes it');
reset role;
select is((select count(*)::int from public.machines where name = 'ML1' and is_active), 0, 'the machine is gone');

-- Restore.
select pg_temp.act_as('abababab-0000-4000-8000-0000000000aa');
select lives_ok(format('select public.restore_machine(%L)', pg_temp.machine('ML1', false)), 'the Team Lead restores it');
reset role;
select is((select archived_at from public.machines where name = 'ML1'), null, 'it is back on the floor');
select is((select count(*)::int from public.tasks where machine_id = pg_temp.machine('ML1')
  and status in ('scheduled', 'due_soon', 'due', 'overdue')), 2, 'each plan opens a new cycle');

-- History blocks delete.
update public.tasks set status = 'done', closed_at = now()
where machine_id = pg_temp.machine('ML1') and plan_id = (select id from public.plans where name = 'Dias'
  and template_id = 'abababab-4444-4000-8000-000000000001');
select pg_temp.act_as('abababab-0000-4000-8000-0000000000aa');
select is(public.can_delete_machine(pg_temp.machine('ML1')), false, 'a machine with maintenance is not offered delete');
select throws_ok(format('select public.delete_machine(%L)', pg_temp.machine('ML1')),
  '55000', 'machine_has_history', 'a machine with maintenance cannot be deleted');
select pg_temp.act_as('abababab-0000-4000-8000-00000000000a');
select throws_ok(format('select public.delete_machine(%L)', pg_temp.machine('ML1')),
  '42501', null, 'a técnico cannot delete a machine');

-- Readings stay append-only outside delete_machine; a direct deactivation is stamped too.
reset role;
select throws_ok(format('delete from public.hour_readings where machine_id = %L', pg_temp.machine('ML1')),
  '42501', null, 'readings cannot be deleted directly');
update public.machines set is_active = false where id = pg_temp.machine('ML1');
select ok((select archived_at is not null from public.machines where id = pg_temp.machine('ML1', false)),
  'switching a machine off directly records the archive time');

select * from finish();
rollback;
