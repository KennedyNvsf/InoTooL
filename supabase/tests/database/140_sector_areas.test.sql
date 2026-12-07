-- Sector areas (ticket #59): Team Lead links areas to sectors; machines only in linked areas;
-- an area with machines can't be unlinked; everyone active reads.
begin;

create extension if not exists pgtap with schema extensions;

select plan(9);

insert into auth.users (id, email, aud, role) values
  ('eeeeeeee-0000-4000-8000-0000000000aa', 'sa_tl@example.test', 'authenticated', 'authenticated'),
  ('eeeeeeee-0000-4000-8000-00000000000a', 'sa_a@example.test', 'authenticated', 'authenticated'),
  ('eeeeeeee-0000-4000-8000-00000000000d', 'sa_d@example.test', 'authenticated', 'authenticated');

insert into public.profiles (id, full_name, email, work_id_hash, work_id_last4, role, is_active) values
  ('eeeeeeee-0000-4000-8000-0000000000aa', 'Team Lead', 'sa_tl@example.test', 'x', '1', 'team_lead', true),
  ('eeeeeeee-0000-4000-8000-00000000000a', 'Técnico', 'sa_a@example.test', 'x', '2', 'tecnico', true),
  ('eeeeeeee-0000-4000-8000-00000000000d', 'Desativado', 'sa_d@example.test', 'x', '3', 'tecnico', false);

create function pg_temp.act_as(person uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end;
$$;

select pg_temp.act_as('eeeeeeee-0000-4000-8000-0000000000aa');
select lives_ok($$insert into public.sectors (id, name, position, created_by)
  values ('eeeeeeee-3333-4000-8000-000000000001', 'Penteadeiras SA', 95, 'eeeeeeee-0000-4000-8000-0000000000aa')$$,
  'the Team Lead adds a sector and is recorded as its creator');
select lives_ok($$insert into public.working_areas (id, name, short_code, position)
  values ('eeeeeeee-5555-4000-8000-000000000001', 'Fiação SA', 'SAF', 95)$$,
  'the Team Lead adds an area');
select lives_ok($$insert into public.sector_areas (sector_id, working_area_id)
  values ('eeeeeeee-3333-4000-8000-000000000001', 'eeeeeeee-5555-4000-8000-000000000001')$$,
  'the Team Lead links the area to the sector');

reset role;
insert into public.working_areas (id, name, short_code, position)
values ('eeeeeeee-5555-4000-8000-000000000002', 'Fiação SA 2', 'SAG', 96);
insert into public.machine_templates (id, sector_id, model_name)
values ('eeeeeeee-4444-4000-8000-000000000001', 'eeeeeeee-3333-4000-8000-000000000001', 'Modelo SA');

select lives_ok($$insert into public.machines (id, name, sector_id, working_area_id, template_id)
  values ('eeeeeeee-6666-4000-8000-000000000001', 'Pent1', 'eeeeeeee-3333-4000-8000-000000000001',
          'eeeeeeee-5555-4000-8000-000000000001', 'eeeeeeee-4444-4000-8000-000000000001')$$,
  'a machine in a linked area');
select throws_ok($$insert into public.machines (name, sector_id, working_area_id, template_id)
  values ('Pent2', 'eeeeeeee-3333-4000-8000-000000000001',
          'eeeeeeee-5555-4000-8000-000000000002', 'eeeeeeee-4444-4000-8000-000000000001')$$,
  '23503', null, 'a machine in an area not linked to its sector is refused');
select throws_ok($$delete from public.sector_areas where sector_id = 'eeeeeeee-3333-4000-8000-000000000001'
  and working_area_id = 'eeeeeeee-5555-4000-8000-000000000001'$$,
  '23503', null, 'an area with machines cannot be unlinked');

select pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000a');
select is((select count(*)::int from public.sector_areas where sector_id = 'eeeeeeee-3333-4000-8000-000000000001'), 1,
  'a técnico reads sector areas');
select throws_ok($$insert into public.sector_areas (sector_id, working_area_id)
  values ('eeeeeeee-3333-4000-8000-000000000001', 'eeeeeeee-5555-4000-8000-000000000002')$$,
  '42501', null, 'a técnico cannot link areas');

select pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000d');
select is((select count(*)::int from public.sector_areas), 0, 'a deactivated person reads no sector areas');

select * from finish();
rollback;
