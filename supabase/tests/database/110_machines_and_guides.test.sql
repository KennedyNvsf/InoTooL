-- Machines and the guides bucket (ticket #56): names unique per area, template from the
-- machine's own sector, reads for everyone active, writes for the Team Lead only. Guides
-- themselves are covered in 160_guides.test.sql since #63.
begin;

create extension if not exists pgtap with schema extensions;

select plan(10);

insert into auth.users (id, email, aud, role) values
  ('bbbbbbbb-0000-4000-8000-0000000000aa', 'mg_tl@example.test', 'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-4000-8000-00000000000a', 'mg_a@example.test', 'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-4000-8000-00000000000c', 'mg_c@example.test', 'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-4000-8000-00000000000d', 'mg_d@example.test', 'authenticated', 'authenticated');

insert into public.profiles (id, full_name, email, work_id_hash, work_id_last4, role, is_active) values
  ('bbbbbbbb-0000-4000-8000-0000000000aa', 'Team Lead', 'mg_tl@example.test', 'x', '1', 'team_lead', true),
  ('bbbbbbbb-0000-4000-8000-00000000000a', 'Técnico', 'mg_a@example.test', 'x', '2', 'tecnico', true),
  ('bbbbbbbb-0000-4000-8000-00000000000c', 'Consulta', 'mg_c@example.test', 'x', '3', 'consulta', true),
  ('bbbbbbbb-0000-4000-8000-00000000000d', 'Desativado', 'mg_d@example.test', 'x', '4', 'tecnico', false);

insert into public.sectors (id, name, position) values
  ('bbbbbbbb-3333-4000-8000-000000000001', 'Teste MG 1', 91),
  ('bbbbbbbb-3333-4000-8000-000000000002', 'Teste MG 2', 92);
insert into public.working_areas (id, name, short_code, position) values
  ('bbbbbbbb-5555-4000-8000-000000000001', 'Área MG 1', 'MGA', 91),
  ('bbbbbbbb-5555-4000-8000-000000000002', 'Área MG 2', 'MGB', 92);
insert into public.sector_areas (sector_id, working_area_id) values
  ('bbbbbbbb-3333-4000-8000-000000000001', 'bbbbbbbb-5555-4000-8000-000000000001'),
  ('bbbbbbbb-3333-4000-8000-000000000001', 'bbbbbbbb-5555-4000-8000-000000000002');
insert into public.machine_templates (id, sector_id, model_name) values
  ('bbbbbbbb-4444-4000-8000-000000000001', 'bbbbbbbb-3333-4000-8000-000000000001', 'Modelo MG 1'),
  ('bbbbbbbb-4444-4000-8000-000000000002', 'bbbbbbbb-3333-4000-8000-000000000002', 'Modelo MG 2');

create function pg_temp.act_as(person uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end;
$$;

-- Bucket.
select ok((select not public from storage.buckets where id = 'guides'), 'the guides bucket is private');
select is((select file_size_limit from storage.buckets where id = 'guides'), 26214400::bigint,
  'guides are limited to 25 MB');
select is((select allowed_mime_types from storage.buckets where id = 'guides'), array['application/pdf'],
  'guides accept PDF only');

-- Team Lead writes.
select pg_temp.act_as('bbbbbbbb-0000-4000-8000-0000000000aa');
select lives_ok($$insert into public.machines (id, name, sector_id, working_area_id, template_id)
  values ('bbbbbbbb-6666-4000-8000-000000000001', 'Lam1', 'bbbbbbbb-3333-4000-8000-000000000001',
          'bbbbbbbb-5555-4000-8000-000000000001', 'bbbbbbbb-4444-4000-8000-000000000001')$$,
  'the Team Lead adds a machine');
select matches((select external_key from public.machines where id = 'bbbbbbbb-6666-4000-8000-000000000001'),
  '^m-[0-9a-f]{12}$', 'a stable external key is generated');
select throws_ok($$insert into public.machines (name, sector_id, working_area_id, template_id)
  values ('Lam1', 'bbbbbbbb-3333-4000-8000-000000000001', 'bbbbbbbb-5555-4000-8000-000000000001',
          'bbbbbbbb-4444-4000-8000-000000000001')$$,
  '23505', null, 'the same name twice in one area is refused');
select lives_ok($$insert into public.machines (name, sector_id, working_area_id, template_id)
  values ('Lam1', 'bbbbbbbb-3333-4000-8000-000000000001', 'bbbbbbbb-5555-4000-8000-000000000002',
          'bbbbbbbb-4444-4000-8000-000000000001')$$,
  'the same name in another area is fine');
select throws_ok($$insert into public.machines (name, sector_id, working_area_id, template_id)
  values ('Lam9', 'bbbbbbbb-3333-4000-8000-000000000001', 'bbbbbbbb-5555-4000-8000-000000000001',
          'bbbbbbbb-4444-4000-8000-000000000002')$$,
  '23503', null, 'a template from another sector is refused');

-- Consulta: cannot add machines.
select pg_temp.act_as('bbbbbbbb-0000-4000-8000-00000000000c');
select throws_ok($$insert into public.machines (name, sector_id, working_area_id, template_id)
  values ('Lam7', 'bbbbbbbb-3333-4000-8000-000000000001', 'bbbbbbbb-5555-4000-8000-000000000001',
          'bbbbbbbb-4444-4000-8000-000000000001')$$,
  '42501', null, 'Consulta cannot add machines');

-- Deactivated: sees nothing.
select pg_temp.act_as('bbbbbbbb-0000-4000-8000-00000000000d');
select is((select count(*)::int from public.machines) + (select count(*)::int from storage.objects where bucket_id = 'guides'), 0,
  'a deactivated person reads no machines or guide files');

select * from finish();
rollback;
