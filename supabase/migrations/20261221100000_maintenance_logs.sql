-- Maintenance logs and corrections (ticket #87; brief §3, §4, §9, §11; ADR-003, 008, 009).
-- A log is the técnico's record of a task: the template version it was filled in, the field
-- values, notes, the counter reading, when it was done and how long it took. Its id is
-- generated on the device and is the idempotency key: the same log sent twice is saved once.
-- The first log to reach the server closes its task and opens the next cycle; a later log for
-- a task already closed is kept as an extra log and flagged for Team Lead review (offline
-- conflict rule). Corrections keep the previous values with a required reason.
-- Guide: docs/guides/logging-and-sync.md

create table public.maintenance_logs (
  -- Generated on the device: the idempotency key (ADR-008).
  id uuid primary key,
  task_id uuid references public.tasks (id) on delete restrict,
  machine_id uuid not null references public.machines (id) on delete restrict,
  plan_id uuid not null references public.plans (id) on delete restrict,
  template_version_id uuid not null references public.template_versions (id) on delete restrict,
  "values" jsonb not null default '{}'::jsonb check (jsonb_typeof("values") = 'object'),
  notes text check (char_length(notes) <= 2000),
  hours_reading numeric(12, 1) check (hours_reading >= 0 and hours_reading < 10000000),
  duration_minutes integer check (duration_minutes between 1 and 1440),
  -- When the work was done, from the device; received_at is when the server got it.
  recorded_at timestamptz not null,
  received_at timestamptz not null default now(),
  author_id uuid not null references public.profiles (id) on delete restrict,
  app_session_id uuid references public.app_sessions (id) on delete set null,
  -- Offline conflict: the task was already closed when this log arrived.
  is_extra boolean not null default false,
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null,
  -- Void (Team Lead, M5): the log stays, marked voided.
  voided_at timestamptz,
  voided_by uuid references public.profiles (id) on delete set null,
  void_reason text check (char_length(btrim(void_reason)) between 3 and 500),
  updated_at timestamptz not null default now(),
  constraint maintenance_logs_void_complete check (
    (voided_at is null) = (voided_by is null) and (voided_at is null) = (void_reason is null)
  )
);
create index maintenance_logs_machine_recorded_idx on public.maintenance_logs (machine_id, recorded_at desc);
create index maintenance_logs_task_id_idx on public.maintenance_logs (task_id);
create index maintenance_logs_plan_id_idx on public.maintenance_logs (plan_id);
create index maintenance_logs_template_version_id_idx on public.maintenance_logs (template_version_id);
create index maintenance_logs_author_id_idx on public.maintenance_logs (author_id);
create index maintenance_logs_app_session_id_idx on public.maintenance_logs (app_session_id);
create index maintenance_logs_reviewed_by_idx on public.maintenance_logs (reviewed_by);
create index maintenance_logs_voided_by_idx on public.maintenance_logs (voided_by);
create index maintenance_logs_extra_idx on public.maintenance_logs (received_at desc) where is_extra and reviewed_at is null;

create trigger maintenance_logs_set_updated_at
before update on public.maintenance_logs
for each row execute function private.set_updated_at();

create table public.log_revisions (
  id uuid primary key default gen_random_uuid(),
  log_id uuid not null references public.maintenance_logs (id) on delete cascade,
  previous_values jsonb not null,
  previous_notes text,
  previous_duration_minutes integer,
  reason text not null check (char_length(btrim(reason)) between 3 and 500),
  author_id uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now()
);
create index log_revisions_log_id_idx on public.log_revisions (log_id, created_at desc);
create index log_revisions_author_id_idx on public.log_revisions (author_id);

-- The links the earlier migrations left for this one.
alter table public.tasks
  add constraint tasks_done_log_fkey foreign key (done_log_id)
  references public.maintenance_logs (id) on delete set null
  -- Checked at the end of each statement as usual; deferrable so a test can close a task
  -- with a stand-in log id inside its own transaction (120_scheduling).
  deferrable initially immediate;
create index tasks_done_log_id_idx on public.tasks (done_log_id);
alter table public.hour_readings
  add constraint hour_readings_log_fkey foreign key (log_id)
  references public.maintenance_logs (id) on delete set null;
create index hour_readings_log_id_idx on public.hour_readings (log_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- Who may log and correct (brief §3)
-- ─────────────────────────────────────────────────────────────────────────────

-- Create a log: Team Lead any task; técnico tasks assigned to them or in granted sectors.
create function private.can_log_task(p_task public.tasks)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  -- coalesce: an unassigned task compares as NULL, which must mean «no», never «unknown».
  select coalesce(case private.current_app_role()
    when 'team_lead' then true
    when 'tecnico' then
      coalesce(p_task.assigned_to = (select auth.uid()), false)
      or coalesce(private.has_sector_access(
        (select m.sector_id from public.machines m where m.id = p_task.machine_id)), false)
    else false
  end, false);
$$;
revoke all on function private.can_log_task(public.tasks) from public;

-- Correct a log: Team Lead any; técnico their own within 24 h of saving, or any log in a
-- granted sector. Never a voided log.
create function private.can_correct_log(p_log public.maintenance_logs)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(p_log.voided_at is null and case private.current_app_role()
    when 'team_lead' then true
    when 'tecnico' then
      coalesce(p_log.author_id = (select auth.uid()) and p_log.received_at > now() - interval '24 hours', false)
      or coalesce(private.has_sector_access(
        (select m.sector_id from public.machines m where m.id = p_log.machine_id)), false)
    else false
  end, false);
$$;
revoke all on function private.can_correct_log(public.maintenance_logs) from public;

-- ─────────────────────────────────────────────────────────────────────────────
-- submit_log
-- ─────────────────────────────────────────────────────────────────────────────

create function public.submit_log(
  p_id uuid,
  p_task_id uuid,
  p_template_version_id uuid,
  p_values jsonb,
  p_recorded_at timestamptz,
  p_notes text default null,
  p_hours numeric default null,
  p_duration_minutes integer default null,
  p_app_session_id uuid default null
)
returns table (log_id uuid, outcome text, next_task_id uuid)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  v_task public.tasks%rowtype;
  v_machine public.machines%rowtype;
  v_existing public.maintenance_logs%rowtype;
  v_template uuid;
  v_session uuid;
  v_extra boolean;
  v_next uuid;
begin
  -- Idempotency: the same log id is saved once; sending it again returns what happened.
  select * into v_existing from public.maintenance_logs l where l.id = p_id;
  if found then
    if v_existing.author_id <> me then
      raise exception 'log id already used' using errcode = '23505';
    end if;
    return query select v_existing.id, 'duplicate'::text,
      (select t.id from public.tasks t
       where t.machine_id = v_existing.machine_id and t.plan_id = v_existing.plan_id
         and t.status in ('scheduled', 'due_soon', 'due', 'overdue'));
    return;
  end if;

  select * into v_task from public.tasks t where t.id = p_task_id for update;
  if not found then
    raise exception 'task not found' using errcode = 'P0002';
  end if;
  if not private.can_log_task(v_task) then
    raise exception 'not allowed to log this task' using errcode = '42501';
  end if;
  select * into v_machine from public.machines m where m.id = v_task.machine_id;

  select tv.template_id into v_template from public.template_versions tv where tv.id = p_template_version_id;
  if v_template is null or v_template <> v_machine.template_id then
    raise exception 'template_version_mismatch' using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(p_values, 'null'::jsonb)) <> 'object' then
    raise exception 'invalid_values' using errcode = '22023';
  end if;
  -- A few minutes of clock difference between devices is fine; the future is not.
  if p_recorded_at > now() + interval '5 minutes' then
    raise exception 'recorded_in_future' using errcode = '22007';
  end if;

  -- The session must be the author's own; otherwise it is simply not recorded.
  select s.id into v_session from public.app_sessions s
  where s.id = p_app_session_id and s.profile_id = me;

  v_extra := v_task.status in ('done', 'cancelled');

  insert into public.maintenance_logs (
    id, task_id, machine_id, plan_id, template_version_id, "values", notes, hours_reading,
    duration_minutes, recorded_at, author_id, app_session_id, is_extra
  ) values (
    p_id, v_task.id, v_task.machine_id, v_task.plan_id, p_template_version_id, p_values,
    nullif(btrim(p_notes), ''), p_hours, p_duration_minutes, p_recorded_at, me, v_session, v_extra
  );

  -- The counter reading from the log, under the same rules as any manual reading (a value
  -- below the latest earlier reading is refused: 23514).
  if p_hours is not null then
    insert into public.hour_readings (machine_id, reading, read_at, source, recorded_by, log_id)
    values (v_task.machine_id, p_hours, p_recorded_at, 'manual', me, p_id);
  end if;

  if v_extra then
    v_next := (select t.id from public.tasks t
               where t.machine_id = v_task.machine_id and t.plan_id = v_task.plan_id
                 and t.status in ('scheduled', 'due_soon', 'due', 'overdue'));
    return query select p_id, 'extra'::text, v_next;
    return;
  end if;

  v_next := private.complete_task(v_task.id, p_id, p_recorded_at, p_hours);
  return query select p_id, 'saved'::text, v_next;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- correct_log: values, notes and duration; the date and the counter reading drive the
-- schedule, so they are not corrected here (a void and a new log do that, M5).
-- ─────────────────────────────────────────────────────────────────────────────

create function public.correct_log(
  p_log_id uuid,
  p_values jsonb,
  p_reason text,
  p_notes text default null,
  p_duration_minutes integer default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_log public.maintenance_logs%rowtype;
begin
  select * into v_log from public.maintenance_logs l where l.id = p_log_id for update;
  if not found then
    raise exception 'log not found' using errcode = 'P0002';
  end if;
  if not private.can_correct_log(v_log) then
    raise exception 'not allowed to correct this log' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(p_values, 'null'::jsonb)) <> 'object' then
    raise exception 'invalid_values' using errcode = '22023';
  end if;

  insert into public.log_revisions (log_id, previous_values, previous_notes, previous_duration_minutes, reason, author_id)
  values (v_log.id, v_log."values", v_log.notes, v_log.duration_minutes, btrim(p_reason), (select auth.uid()));

  update public.maintenance_logs
  set "values" = p_values,
      notes = nullif(btrim(p_notes), ''),
      duration_minutes = p_duration_minutes
  where id = v_log.id;
end;
$$;

revoke all on function public.submit_log(uuid, uuid, uuid, jsonb, timestamptz, text, numeric, integer, uuid) from public, anon;
revoke all on function public.correct_log(uuid, jsonb, text, text, integer) from public, anon;
grant execute on function public.submit_log(uuid, uuid, uuid, jsonb, timestamptz, text, numeric, integer, uuid) to authenticated;
grant execute on function public.correct_log(uuid, jsonb, text, text, integer) to authenticated;

-- A machine with any log has history: archive only (#79).
create or replace function private.machine_has_history(p_machine_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.maintenance_logs l where l.machine_id = p_machine_id)
    or exists (
      select 1 from public.tasks t where t.machine_id = p_machine_id and t.status = 'done'
    );
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- RLS: logs are read like tasks (brief §3): Team Lead and Consulta all; a técnico their own
-- logs and logs in granted sectors. Writes only through the functions above.
-- ─────────────────────────────────────────────────────────────────────────────

revoke all on public.maintenance_logs, public.log_revisions from anon, authenticated;
grant select on public.maintenance_logs, public.log_revisions to authenticated;
alter table public.maintenance_logs enable row level security;
alter table public.log_revisions enable row level security;

create policy maintenance_logs_select on public.maintenance_logs
for select to authenticated
using (
  (select private.is_active_user())
  and (
    (select private.current_app_role()) in ('team_lead', 'consulta')
    or author_id = (select auth.uid())
    or private.has_sector_access((select m.sector_id from public.machines m where m.id = machine_id))
  )
);

create policy log_revisions_select on public.log_revisions
for select to authenticated
using (exists (select 1 from public.maintenance_logs l where l.id = log_id));
