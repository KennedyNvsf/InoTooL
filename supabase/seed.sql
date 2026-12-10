-- DEVELOPMENT ONLY. Loaded by `supabase db reset` on local databases.
-- Never run against staging data you want to keep, and never against production: production
-- data is entered in the app by the Team Lead (CLAUDE.md, Data model).
--
-- People (sign in with email + work ID):
--   Team Lead   ana.ribeiro@example.test   1001
--   Técnico     joao.ferreira@example.test 2001   access: Laminadores
--   Técnico     sara.pinto@example.test    2002   access: Contínuos
--   Técnico     rui.costa@example.test     2003   no sector access
--   Técnico     tiago.mendes@example.test  2004   access: Contínuos; hasn't done first access (#27)
--   Técnico     marta.sousa@example.test   2005   access: Laminadores; profile e2e (#28)
--   Consulta    carla.lopes@example.test   3001
-- example.test never receives mail; local Supabase catches it in Mailpit anyway.

-- Fixed ids (...101 Team Lead, ...201-205 técnicos, ...301 Consulta) so tests and docs can refer to them.

with people (id, email, full_name, work_id, role) as (
  values
    ('00000000-0000-4000-8000-000000000101'::uuid,  'ana.ribeiro@example.test',   'Ana Ribeiro',   '1001', 'team_lead'::public.app_role),
    ('00000000-0000-4000-8000-000000000201'::uuid, 'joao.ferreira@example.test', 'João Ferreira', '2001', 'tecnico'::public.app_role),
    ('00000000-0000-4000-8000-000000000202'::uuid, 'sara.pinto@example.test',    'Sara Pinto',    '2002', 'tecnico'::public.app_role),
    ('00000000-0000-4000-8000-000000000203'::uuid, 'rui.costa@example.test',     'Rui Costa',     '2003', 'tecnico'::public.app_role),
    ('00000000-0000-4000-8000-000000000204'::uuid, 'tiago.mendes@example.test',  'Tiago Mendes',  '2004', 'tecnico'::public.app_role),
    ('00000000-0000-4000-8000-000000000205'::uuid, 'marta.sousa@example.test',   'Marta Sousa',   '2005', 'tecnico'::public.app_role),
    ('00000000-0000-4000-8000-000000000301'::uuid,   'carla.lopes@example.test',   'Carla Lopes',   '3001', 'consulta'::public.app_role)
),
users as (
  -- The auth server reads the token columns as strings and fails on NULL, so a user created by
  -- SQL sets them to '' as the Admin API does.
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, phone_change, phone_change_token, reauthentication_token
  )
  select
    '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email, '',
    now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(),
    '', '', '', '', '', '', '', ''
  from people
  returning id
),
identities as (
  insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at)
  select gen_random_uuid(), p.id, p.id::text, 'email',
    jsonb_build_object('sub', p.id::text, 'email', p.email, 'email_verified', true), now(), now()
  from people p
  join users u on u.id = p.id
  returning user_id
)
insert into public.profiles (id, full_name, email, work_id_hash, work_id_last4, role)
select p.id, p.full_name, p.email, extensions.crypt(p.work_id, extensions.gen_salt('bf', 10)),
  right(p.work_id, 4), p.role
from people p
join identities i on i.user_id = p.id;

insert into public.notification_prefs (profile_id)
select id from public.profiles;

-- Everyone has done first access except Tiago, whom the first-access e2e uses (#27).
update public.profiles set onboarded_at = now()
where id <> '00000000-0000-4000-8000-000000000204';

insert into public.sectors (id, name, position) values
  ('00000000-0000-4000-8000-000000001001', 'Laminadores', 1),
  ('00000000-0000-4000-8000-000000001002', 'Contínuos', 2);

insert into public.working_areas (id, name, short_code, position) values
  ('00000000-0000-4000-8000-000000002001', 'Fiação 1', 'F1', 1),
  ('00000000-0000-4000-8000-000000002002', 'Fiação 2', 'F2', 2);

-- Which areas each sector has (#59): Laminadores in F1 and F2, Contínuos in F2.
insert into public.sector_areas (sector_id, working_area_id, position) values
  ('00000000-0000-4000-8000-000000001001', '00000000-0000-4000-8000-000000002001', 1),
  ('00000000-0000-4000-8000-000000001001', '00000000-0000-4000-8000-000000002002', 2),
  ('00000000-0000-4000-8000-000000001002', '00000000-0000-4000-8000-000000002002', 1);

insert into public.sector_access (profile_id, sector_id, granted_by) values
  ('00000000-0000-4000-8000-000000000201'::uuid, '00000000-0000-4000-8000-000000001001', '00000000-0000-4000-8000-000000000101'::uuid),
  ('00000000-0000-4000-8000-000000000202'::uuid, '00000000-0000-4000-8000-000000001002', '00000000-0000-4000-8000-000000000101'::uuid),
  ('00000000-0000-4000-8000-000000000204'::uuid, '00000000-0000-4000-8000-000000001002', '00000000-0000-4000-8000-000000000101'::uuid),
  ('00000000-0000-4000-8000-000000000205'::uuid, '00000000-0000-4000-8000-000000001001', '00000000-0000-4000-8000-000000000101'::uuid);

-- A machine model with its first field version (#60), so TL-05 has something to show.
insert into public.machine_templates (id, sector_id, model_name, created_by) values
  ('00000000-0000-4000-8000-000000003001', '00000000-0000-4000-8000-000000001002', 'Contínuo · Rieter', '00000000-0000-4000-8000-000000000101');

insert into public.template_versions (template_id, version, fields, created_by) values
  ('00000000-0000-4000-8000-000000003001', 1, '[
    {"id": "fusos-lubrificados", "type": "check", "label": "Fusos lubrificados", "required": true},
    {"id": "leitura-do-contador", "type": "number", "label": "Leitura do contador", "required": true, "unit": "h", "decimals": 0, "updatesHours": true, "help": "Mostrar a leitura anterior"},
    {"id": "notas", "type": "text", "label": "Notas", "required": false}
  ]'::jsonb, '00000000-0000-4000-8000-000000000101');

-- Laminador models (#64): one with a plan, one without (its machine shows «Sem plano»).
insert into public.machine_templates (id, sector_id, model_name, created_by) values
  ('00000000-0000-4000-8000-000000003002', '00000000-0000-4000-8000-000000001001', 'Laminador · Rieter', '00000000-0000-4000-8000-000000000101'),
  ('00000000-0000-4000-8000-000000003003', '00000000-0000-4000-8000-000000001001', 'Laminador · Trützschler', '00000000-0000-4000-8000-000000000101');

insert into public.template_versions (template_id, version, fields, created_by) values
  ('00000000-0000-4000-8000-000000003002', 1, '[{"id": "cilindros-limpos", "type": "check", "label": "Cilindros limpos", "required": true}]'::jsonb, '00000000-0000-4000-8000-000000000101');

-- Plans first: a machine opens one task per active plan of its model when it is created.
insert into public.plans (id, template_id, name, interval_days, interval_hours, warn_days, warn_hours, position) values
  ('00000000-0000-4000-8000-000000005001', '00000000-0000-4000-8000-000000003001', 'Lubrificação dos fusos', 90, 1500, 7, 100, 1),
  ('00000000-0000-4000-8000-000000005002', '00000000-0000-4000-8000-000000003001', 'Limpeza geral', 30, null, 3, null, 2),
  ('00000000-0000-4000-8000-000000005003', '00000000-0000-4000-8000-000000003002', 'Limpeza e afinação', 30, null, 3, null, 1);

-- Machines (#64). Names repeat across areas («F1 · Lam1», «F2 · Lam1»).
insert into public.machines (id, name, sector_id, working_area_id, template_id, position, created_by) values
  ('00000000-0000-4000-8000-000000004001', 'Lam1', '00000000-0000-4000-8000-000000001001', '00000000-0000-4000-8000-000000002001', '00000000-0000-4000-8000-000000003002', 1, '00000000-0000-4000-8000-000000000101'),
  ('00000000-0000-4000-8000-000000004002', 'Lam2', '00000000-0000-4000-8000-000000001001', '00000000-0000-4000-8000-000000002001', '00000000-0000-4000-8000-000000003002', 2, '00000000-0000-4000-8000-000000000101'),
  ('00000000-0000-4000-8000-000000004003', 'Lam3', '00000000-0000-4000-8000-000000001001', '00000000-0000-4000-8000-000000002001', '00000000-0000-4000-8000-000000003003', 3, '00000000-0000-4000-8000-000000000101'),
  ('00000000-0000-4000-8000-000000004004', 'Lam1', '00000000-0000-4000-8000-000000001001', '00000000-0000-4000-8000-000000002002', '00000000-0000-4000-8000-000000003002', 1, '00000000-0000-4000-8000-000000000101'),
  ('00000000-0000-4000-8000-000000004005', 'Cont3', '00000000-0000-4000-8000-000000001002', '00000000-0000-4000-8000-000000002002', '00000000-0000-4000-8000-000000003001', 1, '00000000-0000-4000-8000-000000000101'),
  ('00000000-0000-4000-8000-000000004006', 'Cont4', '00000000-0000-4000-8000-000000001002', '00000000-0000-4000-8000-000000002002', '00000000-0000-4000-8000-000000003001', 2, '00000000-0000-4000-8000-000000000101');

-- An hours reading from yesterday on Cont4 (its hour-based deadline is measured from it).
insert into public.hour_readings (machine_id, reading, read_at, source, recorded_by) values
  ('00000000-0000-4000-8000-000000004006', 38390, now() - interval '1 day', 'manual', '00000000-0000-4000-8000-000000000101');
