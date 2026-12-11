-- Guides by machine model (ticket #63): content rules, the model's folder, plan links within the
-- model, reads for everyone active, writes and uploads for the Team Lead only.
begin;

create extension if not exists pgtap with schema extensions;

select plan(18);

insert into auth.users (id, email, aud, role) values
  ('ffffffff-0000-4000-8000-0000000000aa', 'gd_tl@example.test', 'authenticated', 'authenticated'),
  ('ffffffff-0000-4000-8000-00000000000a', 'gd_a@example.test', 'authenticated', 'authenticated'),
  ('ffffffff-0000-4000-8000-00000000000d', 'gd_d@example.test', 'authenticated', 'authenticated');

insert into public.profiles (id, full_name, email, work_id_hash, work_id_last4, role, is_active) values
  ('ffffffff-0000-4000-8000-0000000000aa', 'Team Lead', 'gd_tl@example.test', 'x', '1', 'team_lead', true),
  ('ffffffff-0000-4000-8000-00000000000a', 'Técnico', 'gd_a@example.test', 'x', '2', 'tecnico', true),
  ('ffffffff-0000-4000-8000-00000000000d', 'Desativado', 'gd_d@example.test', 'x', '4', 'tecnico', false);

insert into public.sectors (id, name, position) values ('ffffffff-3333-4000-8000-000000000001', 'Teste GD', 97);
insert into public.machine_templates (id, sector_id, model_name) values
  ('ffffffff-4444-4000-8000-000000000001', 'ffffffff-3333-4000-8000-000000000001', 'Modelo GD 1'),
  ('ffffffff-4444-4000-8000-000000000002', 'ffffffff-3333-4000-8000-000000000001', 'Modelo GD 2');
insert into public.plans (id, template_id, name, interval_days) values
  ('ffffffff-8888-4000-8000-000000000001', 'ffffffff-4444-4000-8000-000000000001', 'Plano GD 1', 30),
  ('ffffffff-8888-4000-8000-000000000002', 'ffffffff-4444-4000-8000-000000000002', 'Plano GD 2', 30);

create function pg_temp.act_as(person uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end;
$$;

-- Team Lead: content rules.
select pg_temp.act_as('ffffffff-0000-4000-8000-0000000000aa');
select lives_ok($$insert into public.guides (id, template_id, title, storage_path, file_name, file_size)
  values ('ffffffff-9999-4000-8000-000000000001', 'ffffffff-4444-4000-8000-000000000001', 'Manual',
          'ffffffff-4444-4000-8000-000000000001/ffffffff-7777-4000-8000-000000000001.pdf', 'manual.pdf', 1100000)$$,
  'a PDF guide in the model''s folder');
select lives_ok($$insert into public.guides (id, template_id, title, youtube_url)
  values ('ffffffff-9999-4000-8000-000000000002', 'ffffffff-4444-4000-8000-000000000001', 'Vídeo',
          'https://www.youtube.com/watch?v=dQw4w9WgXcQ')$$,
  'a YouTube guide');
select throws_ok($$insert into public.guides (template_id, title) values ('ffffffff-4444-4000-8000-000000000001', 'Vazio')$$,
  '23514', null, 'a guide needs a PDF or a video');
select throws_ok($$insert into public.guides (template_id, title, youtube_url)
  values ('ffffffff-4444-4000-8000-000000000001', 'Outro site', 'https://example.com/video')$$,
  '23514', null, 'only YouTube links are accepted');
select throws_ok($$insert into public.guides (template_id, title, storage_path, file_name, file_size)
  values ('ffffffff-4444-4000-8000-000000000001', 'Pasta errada',
          'ffffffff-4444-4000-8000-000000000002/ffffffff-7777-4000-8000-000000000002.pdf', 'a.pdf', 10)$$,
  '23514', null, 'a PDF must sit in its own model''s folder');
select throws_ok($$insert into public.guides (template_id, title, storage_path)
  values ('ffffffff-4444-4000-8000-000000000001', 'Sem nome',
          'ffffffff-4444-4000-8000-000000000001/ffffffff-7777-4000-8000-000000000003.pdf')$$,
  '23514', null, 'a PDF keeps its file name and size');
select throws_ok($$insert into public.guides (template_id, title, storage_path, file_name, file_size)
  values ('ffffffff-4444-4000-8000-000000000001', 'Grande',
          'ffffffff-4444-4000-8000-000000000001/ffffffff-7777-4000-8000-000000000004.pdf', 'b.pdf', 26214401)$$,
  '23514', null, 'a PDF over 25 MB is refused');

-- Plan links stay within the model.
select lives_ok($$insert into public.guide_plans (guide_id, plan_id, template_id)
  values ('ffffffff-9999-4000-8000-000000000001', 'ffffffff-8888-4000-8000-000000000001', 'ffffffff-4444-4000-8000-000000000001')$$,
  'a guide links to a plan of its model');
select throws_ok($$insert into public.guide_plans (guide_id, plan_id, template_id)
  values ('ffffffff-9999-4000-8000-000000000001', 'ffffffff-8888-4000-8000-000000000002', 'ffffffff-4444-4000-8000-000000000001')$$,
  '23503', null, 'a plan from another model is refused');
select throws_ok($$insert into public.guide_plans (guide_id, plan_id, template_id)
  values ('ffffffff-9999-4000-8000-000000000001', 'ffffffff-8888-4000-8000-000000000002', 'ffffffff-4444-4000-8000-000000000002')$$,
  '23503', null, 'the link''s model must be the guide''s');

-- Uploads go into a model's folder.
select lives_ok($$insert into storage.objects (bucket_id, name)
  values ('guides', 'ffffffff-4444-4000-8000-000000000001/ffffffff-7777-4000-8000-000000000001.pdf')$$,
  'the Team Lead uploads into a model folder');
select throws_ok($$insert into storage.objects (bucket_id, name)
  values ('guides', 'not-a-model/file.pdf')$$,
  '42501', null, 'uploads outside a model folder are refused');

-- Técnico: reads, cannot write or upload.
select pg_temp.act_as('ffffffff-0000-4000-8000-00000000000a');
select is((select count(*)::int from public.guides where template_id = 'ffffffff-4444-4000-8000-000000000001'), 2,
  'a técnico reads guides');
select is((select count(*)::int from public.guide_plans where template_id = 'ffffffff-4444-4000-8000-000000000001'), 1,
  'a técnico reads which plans show a guide');
select throws_ok($$insert into public.guides (template_id, title, youtube_url)
  values ('ffffffff-4444-4000-8000-000000000001', 'Técnico', 'https://youtu.be/dQw4w9WgXcQ')$$,
  '42501', null, 'a técnico cannot add a guide');
select throws_ok($$insert into storage.objects (bucket_id, name)
  values ('guides', 'ffffffff-4444-4000-8000-000000000001/ffffffff-7777-4000-8000-000000000005.pdf')$$,
  '42501', null, 'a técnico cannot upload');

-- Deactivated: sees nothing. Removing the model removes its guides and links.
select pg_temp.act_as('ffffffff-0000-4000-8000-00000000000d');
select is((select count(*)::int from public.guides) + (select count(*)::int from public.guide_plans), 0,
  'a deactivated person reads no guides');
reset role;
delete from public.plans where id = 'ffffffff-8888-4000-8000-000000000001';
select is((select count(*)::int from public.guide_plans where guide_id = 'ffffffff-9999-4000-8000-000000000001'), 0,
  'a deleted plan leaves no link behind');

select * from finish();
rollback;
