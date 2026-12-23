-- Voiding a log and the review list (ticket #112): who voids, the reason, the deadline restored
-- (task reopened, its next cycle cancelled), the reading ignored, an extra log taking the voided
-- one's place, a next cycle with a log blocking the void, the author told once, and logs listed
-- for review (offline conflicts, «Não fui eu» sessions) until reviewed.
begin;

create extension if not exists pgtap with schema extensions;

select plan(24);

insert into auth.users (id, email, aud, role) values
  ('cdcd1111-0000-4000-8000-0000000000aa', 'vr_tl@example.test', 'authenticated', 'authenticated'),
  ('cdcd1111-0000-4000-8000-00000000000a', 'vr_a@example.test', 'authenticated', 'authenticated');
insert into public.profiles (id, full_name, email, work_id_hash, work_id_last4, role, is_active) values
  ('cdcd1111-0000-4000-8000-0000000000aa', 'Team Lead VR', 'vr_tl@example.test', 'x', '1', 'team_lead', true),
  ('cdcd1111-0000-4000-8000-00000000000a', 'Técnico VR', 'vr_a@example.test', 'x', '2', 'tecnico', true);

insert into public.sectors (id, name, position) values ('cdcd1111-3333-4000-8000-000000000001', 'Teste VR', 95);
insert into public.sector_access (profile_id, sector_id)
values ('cdcd1111-0000-4000-8000-00000000000a', 'cdcd1111-3333-4000-8000-000000000001');
insert into public.working_areas (id, name, short_code, position)
values ('cdcd1111-5555-4000-8000-000000000001', 'Área VR', 'VRA', 95);
insert into public.sector_areas (sector_id, working_area_id)
values ('cdcd1111-3333-4000-8000-000000000001', 'cdcd1111-5555-4000-8000-000000000001');
insert into public.machine_templates (id, sector_id, model_name)
values ('cdcd1111-4444-4000-8000-000000000001', 'cdcd1111-3333-4000-8000-000000000001', 'Modelo VR');
insert into public.template_versions (id, template_id, version, fields) values
  ('cdcd1111-7777-4000-8000-000000000001', 'cdcd1111-4444-4000-8000-000000000001', 1, '[]');
insert into public.plans (id, template_id, name, interval_days) values
  ('cdcd1111-8888-4000-8000-000000000001', 'cdcd1111-4444-4000-8000-000000000001', 'Limpeza VR', 30);
insert into public.machines (id, name, sector_id, working_area_id, template_id) values
  ('cdcd1111-6666-4000-8000-000000000001', 'VR1', 'cdcd1111-3333-4000-8000-000000000001',
   'cdcd1111-5555-4000-8000-000000000001', 'cdcd1111-4444-4000-8000-000000000001');

create function pg_temp.act_as(person uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end;
$$;
create function pg_temp.open_task() returns uuid language sql as $$
  select id from public.tasks where machine_id = 'cdcd1111-6666-4000-8000-000000000001'
    and status in ('scheduled', 'due_soon', 'due', 'overdue');
$$;
create function pg_temp.log(p_id uuid, p_task uuid, p_at timestamptz, p_hours numeric default null,
  p_session uuid default null) returns text language sql as $$
  select outcome from public.submit_log(p_id, p_task, 'cdcd1111-7777-4000-8000-000000000001',
    '{}', p_at, null, p_hours, 30, p_session);
$$;
create temp table t1 as select pg_temp.open_task() as id;
grant select on t1 to authenticated;
create temp table original as
  select due_at, status from public.tasks where id = (select id from t1);
grant select on original to authenticated;

-- A técnico closes T1 with a reading: T2 opens from that log.
select pg_temp.act_as('cdcd1111-0000-4000-8000-00000000000a');
select is(pg_temp.log('cdcd1111-aaaa-4000-8000-000000000001', (select id from t1), now() - interval '2 hours', 500),
  'saved', 'the técnico logs T1 (with a counter reading)');
create temp table t2 as select pg_temp.open_task() as id;
grant select on t2 to authenticated;

-- Who voids
select throws_ok($$select public.void_log('cdcd1111-aaaa-4000-8000-000000000001', 'Engano no registo')$$,
  '42501', null, 'a técnico cannot void');
select pg_temp.act_as('cdcd1111-0000-4000-8000-0000000000aa');
select throws_ok($$select public.void_log('cdcd1111-aaaa-4000-8000-000000000001', '  x ')$$,
  '22023', 'reason_required', 'a reason of 3 characters at least');
select throws_ok($$select public.void_log('cdcd1111-aaaa-4000-8000-0000000000ff', 'Engano no registo')$$,
  'P0002', null, 'an unknown log');

-- Void the log that closed T1: T1 back with its deadline, T2 cancelled, reading ignored.
select lives_ok($$select public.void_log('cdcd1111-aaaa-4000-8000-000000000001', '  Máquina errada  ')$$,
  'a Team Lead voids it');
reset role;
select is(
  (select row(voided_by, void_reason)::text from public.maintenance_logs
   where id = 'cdcd1111-aaaa-4000-8000-000000000001'),
  '(cdcd1111-0000-4000-8000-0000000000aa,"Máquina errada")', 'the log keeps who voided it and the trimmed reason');
select is((select row(status, done_log_id, closed_at, due_at)::text from public.tasks where id = (select id from t1)),
  (select row(status, null::uuid, null::timestamptz, due_at)::text from original),
  'T1 is open again with its previous deadline');
select is((select status::text from public.tasks where id = (select id from t2)), 'cancelled',
  'the cycle it opened is cancelled');
select ok((select voided_at is not null from public.hour_readings
           where log_id = 'cdcd1111-aaaa-4000-8000-000000000001'), 'its reading is marked voided');
select is(private.current_machine_hours('cdcd1111-6666-4000-8000-000000000001'), null::numeric,
  'and no longer counts');
select is((select count(*)::integer from public.notifications
           where event = 'log_voided' and recipient_id = 'cdcd1111-0000-4000-8000-00000000000a'), 1,
  'the author is told');
select is((select payload ->> 'reason' || ' / ' || (payload ->> 'voidedBy') from public.notifications
           where event = 'log_voided' and recipient_id = 'cdcd1111-0000-4000-8000-00000000000a'),
  'Máquina errada / Team Lead VR', 'with the reason and who voided it');
select pg_temp.act_as('cdcd1111-0000-4000-8000-0000000000aa');
select lives_ok($$select public.void_log('cdcd1111-aaaa-4000-8000-000000000001', 'Outra vez')$$,
  'voiding again does nothing');
reset role;
select is((select count(*)::integer from public.notifications where event = 'log_voided'
           and recipient_id = 'cdcd1111-0000-4000-8000-00000000000a'), 1, 'and tells nobody twice');

-- An extra log takes the voided one's place.
select pg_temp.act_as('cdcd1111-0000-4000-8000-00000000000a');
select is(pg_temp.log('cdcd1111-aaaa-4000-8000-000000000002', (select id from t1), now() - interval '90 minutes'),
  'saved', 'T1 is logged again');
create temp table t3 as select pg_temp.open_task() as id;
grant select on t3 to authenticated;
select is(pg_temp.log('cdcd1111-aaaa-4000-8000-000000000003', (select id from t1), now() - interval '60 minutes'),
  'extra', 'a second device''s log arrives as extra');

select pg_temp.act_as('cdcd1111-0000-4000-8000-0000000000aa');
select is((select reason from public.logs_to_review where id = 'cdcd1111-aaaa-4000-8000-000000000003'), 'extra',
  'the extra log is listed for review');
select public.void_log('cdcd1111-aaaa-4000-8000-000000000002', 'Registo duplicado');
reset role;
select is((select done_log_id from public.tasks where id = (select id from t1)),
  'cdcd1111-aaaa-4000-8000-000000000003'::uuid, 'the extra log now closes T1');
select is((select cycle_start_at from public.tasks where id = (select id from t3)),
  (select recorded_at from public.maintenance_logs where id = 'cdcd1111-aaaa-4000-8000-000000000003'),
  'and the next cycle restarts from it');

-- A next cycle that already has a log blocks voiding the log that opened it.
select pg_temp.act_as('cdcd1111-0000-4000-8000-00000000000a');
select pg_temp.log('cdcd1111-aaaa-4000-8000-000000000004', (select id from t3), now() - interval '10 minutes');
select pg_temp.act_as('cdcd1111-0000-4000-8000-0000000000aa');
select throws_ok($$select public.void_log('cdcd1111-aaaa-4000-8000-000000000003', 'Registo errado')$$,
  '55000', 'next_cycle_has_logs', 'voiding a log whose next cycle is already logged is refused');

-- Review: «Não fui eu» sessions, marking reviewed.
reset role;
insert into public.app_devices (id, device_key, profile_id) values
  ('cdcd1111-9999-4000-8000-000000000001', gen_random_uuid(), 'cdcd1111-0000-4000-8000-00000000000a');
insert into public.app_sessions (id, profile_id, device_id) values
  ('cdcd1111-9999-4000-8000-0000000000a1', 'cdcd1111-0000-4000-8000-00000000000a', 'cdcd1111-9999-4000-8000-000000000001');
select pg_temp.act_as('cdcd1111-0000-4000-8000-00000000000a');
select pg_temp.log('cdcd1111-aaaa-4000-8000-000000000005', pg_temp.open_task(), now() - interval '5 minutes',
  null, 'cdcd1111-9999-4000-8000-0000000000a1');
reset role;
insert into public.not_me_links (session_id, profile_id, browser, expires_at, used_at)
values ('cdcd1111-9999-4000-8000-0000000000a1', 'cdcd1111-0000-4000-8000-00000000000a', 'Chrome',
        now() + interval '1 day', now());
select pg_temp.act_as('cdcd1111-0000-4000-8000-0000000000aa');
select is((select reason from public.logs_to_review where id = 'cdcd1111-aaaa-4000-8000-000000000005'), 'not_me',
  'a log from a disputed session is listed for review');

select pg_temp.act_as('cdcd1111-0000-4000-8000-00000000000a');
select throws_ok($$select public.mark_log_reviewed('cdcd1111-aaaa-4000-8000-000000000005')$$,
  '42501', null, 'a técnico cannot mark logs reviewed');
select pg_temp.act_as('cdcd1111-0000-4000-8000-0000000000aa');
select public.mark_log_reviewed('cdcd1111-aaaa-4000-8000-000000000005');
select is((select count(*)::integer from public.logs_to_review where id = 'cdcd1111-aaaa-4000-8000-000000000005'), 0,
  'a reviewed log leaves the list');
select is((select count(*)::integer from public.logs_to_review where id = 'cdcd1111-aaaa-4000-8000-000000000002'), 0,
  'a voided log is not listed');

select * from finish();
rollback;
