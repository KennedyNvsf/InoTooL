-- Templates, versions and plans (ticket #55): reads for everyone active, writes for the Team
-- Lead only, versions numbered and immutable, plan interval rules.
begin;

create extension if not exists pgtap with schema extensions;

select plan(18);

insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-4000-8000-0000000000aa', 'tp_tl@example.test', 'authenticated', 'authenticated'),
  ('aaaaaaaa-0000-4000-8000-00000000000a', 'tp_a@example.test', 'authenticated', 'authenticated'),
  ('aaaaaaaa-0000-4000-8000-00000000000c', 'tp_c@example.test', 'authenticated', 'authenticated'),
  ('aaaaaaaa-0000-4000-8000-00000000000d', 'tp_d@example.test', 'authenticated', 'authenticated');

insert into public.profiles (id, full_name, email, work_id_hash, work_id_last4, role, is_active) values
  ('aaaaaaaa-0000-4000-8000-0000000000aa', 'Team Lead', 'tp_tl@example.test', 'x', '1', 'team_lead', true),
  ('aaaaaaaa-0000-4000-8000-00000000000a', 'Técnico', 'tp_a@example.test', 'x', '2', 'tecnico', true),
  ('aaaaaaaa-0000-4000-8000-00000000000c', 'Consulta', 'tp_c@example.test', 'x', '3', 'consulta', true),
  ('aaaaaaaa-0000-4000-8000-00000000000d', 'Desativado', 'tp_d@example.test', 'x', '4', 'tecnico', false);

insert into public.sectors (id, name, position) values ('aaaaaaaa-3333-4000-8000-000000000001', 'Teste TP', 90);
insert into public.machine_templates (id, sector_id, model_name)
values ('aaaaaaaa-4444-4000-8000-000000000001', 'aaaaaaaa-3333-4000-8000-000000000001', 'Contínuo · Teste');

create function pg_temp.act_as(person uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end;
$$;

select ok(not has_function_privilege('anon', 'public.publish_template_version(uuid, jsonb)', 'execute'),
  'anon cannot publish versions');
select ok(not has_table_privilege('authenticated', 'public.template_versions', 'insert'),
  'versions cannot be inserted directly');
select ok(not has_table_privilege('authenticated', 'public.template_versions', 'update'),
  'versions cannot be changed');

-- Técnico: reads, cannot write.
select pg_temp.act_as('aaaaaaaa-0000-4000-8000-00000000000a');
select is((select count(*)::int from public.machine_templates where id = 'aaaaaaaa-4444-4000-8000-000000000001'), 1,
  'a técnico reads templates');
select throws_ok($$insert into public.machine_templates (sector_id, model_name) values ('aaaaaaaa-3333-4000-8000-000000000001', 'Outro')$$,
  '42501', null, 'a técnico cannot create templates');
select throws_ok($$select public.publish_template_version('aaaaaaaa-4444-4000-8000-000000000001', '[]')$$,
  '42501', null, 'a técnico cannot publish fields');
select throws_ok($$insert into public.plans (template_id, name, interval_days) values ('aaaaaaaa-4444-4000-8000-000000000001', 'Mensal', 30)$$,
  '42501', null, 'a técnico cannot create plans');

-- Consulta: reads, cannot write.
select pg_temp.act_as('aaaaaaaa-0000-4000-8000-00000000000c');
select is((select count(*)::int from public.machine_templates where id = 'aaaaaaaa-4444-4000-8000-000000000001'), 1,
  'Consulta reads templates');
select throws_ok($$select public.publish_template_version('aaaaaaaa-4444-4000-8000-000000000001', '[]')$$,
  '42501', null, 'Consulta cannot publish fields');

-- Deactivated: reads nothing.
select pg_temp.act_as('aaaaaaaa-0000-4000-8000-00000000000d');
select is((select count(*)::int from public.machine_templates), 0, 'a deactivated person reads no templates');

-- Team Lead.
select pg_temp.act_as('aaaaaaaa-0000-4000-8000-0000000000aa');
select results_eq(
  $$select version from public.publish_template_version('aaaaaaaa-4444-4000-8000-000000000001', '[{"id":"f1","type":"check","label":"Correias","required":true}]')$$,
  $$values (1)$$, 'the first version is 1');
select results_eq(
  $$select version from public.publish_template_version('aaaaaaaa-4444-4000-8000-000000000001', '[{"id":"f1","type":"check","label":"Correias","required":true},{"id":"f2","type":"number","label":"Horas","required":true,"unit":"h","updatesHours":true}]')$$,
  $$values (2)$$, 'a field change publishes version 2');
select is((select jsonb_array_length(fields) from public.template_versions
  where template_id = 'aaaaaaaa-4444-4000-8000-000000000001' and version = 1), 1,
  'version 1 keeps its fields');
select throws_ok($$select public.publish_template_version('aaaaaaaa-4444-4000-8000-000000000001', '{"not":"an array"}')$$,
  '22023', null, 'fields must be an array');

select lives_ok($$insert into public.plans (template_id, name, interval_days, warn_days, interval_hours, warn_hours)
  values ('aaaaaaaa-4444-4000-8000-000000000001', 'Trimestral', 90, 7, 2000, 150)$$,
  'a plan by days and hours, each with a warning');
select throws_ok($$insert into public.plans (template_id, name) values ('aaaaaaaa-4444-4000-8000-000000000001', 'Sem intervalo')$$,
  '23514', null, 'a plan needs at least one interval');
select throws_ok($$insert into public.plans (template_id, name, interval_days, warn_days) values ('aaaaaaaa-4444-4000-8000-000000000001', 'Aviso longo', 30, 30)$$,
  '23514', null, 'a warning must be shorter than its interval');
select throws_ok($$insert into public.plans (template_id, name, interval_hours, warn_days) values ('aaaaaaaa-4444-4000-8000-000000000001', 'Aviso errado', 500, 3)$$,
  '23514', null, 'a day warning needs a day interval');

select * from finish();
rollback;
