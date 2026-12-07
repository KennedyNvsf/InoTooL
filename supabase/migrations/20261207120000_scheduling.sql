-- Scheduling engine and machine health (ticket #57, brief §4, §9, §11).
-- Each active machine × active plan of its template has exactly one open task. Its due and
-- warning points come from the plan and the cycle start (the last maintenance, or when the
-- machine or plan was added); its status is a pure function of time and machine hours, with the
-- rules mirrored in packages/domain/src/scheduling.ts:
--   - by days: due from 00:00 Lisbon on (cycle start's Lisbon date + interval);
--   - by hours: due when the machine reaches cycle-start hours + interval;
--   - both: whichever comes first; each interval has its own warning window («A vencer»);
--   - overdue from 06:00 Lisbon the morning after the task fell due (the daily sweep).
-- Tasks are written only by these functions and triggers. Notifications for due-soon and overdue
-- tasks are wired in M4, with their email templates; nobody is assigned before TL-04 (M5).
-- Guide: docs/guides/scheduling.md

create type public.task_status as enum (
  'scheduled', 'due_soon', 'due', 'overdue', 'done', 'cancelled'
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  machine_id uuid not null references public.machines (id) on delete restrict,
  -- Removing a plan means deactivating it (its open tasks are cancelled); history stays.
  plan_id uuid not null references public.plans (id) on delete restrict,
  cycle_start_at timestamptz not null,
  -- Null until the machine has an hours reading (#58).
  cycle_start_hours numeric(12, 1),
  due_at timestamptz,
  warn_at timestamptz,
  due_hours numeric(12, 1),
  warn_hours numeric(12, 1),
  -- When the machine reached due_hours; the overdue clock for hour-based tasks starts here.
  hours_reached_at timestamptz,
  assigned_to uuid references public.profiles (id) on delete set null,
  status public.task_status not null default 'scheduled',
  -- The log that closed the task (M4 adds the foreign key with maintenance_logs).
  done_log_id uuid,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tasks_closed_when_finished check ((status in ('done', 'cancelled')) = (closed_at is not null))
);

create unique index tasks_one_open_per_machine_plan on public.tasks (machine_id, plan_id)
where status in ('scheduled', 'due_soon', 'due', 'overdue');
create index tasks_plan_id_idx on public.tasks (plan_id);
create index tasks_status_due_at_idx on public.tasks (status, due_at);
create index tasks_assigned_to_status_idx on public.tasks (assigned_to, status);

create trigger tasks_set_updated_at
before update on public.tasks
for each row execute function private.set_updated_at();

-- ─────────────────────────────────────────────────────────────────────────────
-- Time and status rules
-- ─────────────────────────────────────────────────────────────────────────────

-- 00:00 (or another hour) Lisbon on a date, as an instant. Postgres resolves DST.
create function private.lisbon_wall_time(p_date date, p_hour integer default 0)
returns timestamptz
language sql
immutable
strict
set search_path = ''
as $$
  select (p_date::timestamp + make_interval(hours => p_hour)) at time zone 'Europe/Lisbon';
$$;

create function private.lisbon_date(p_instant timestamptz)
returns date
language sql
immutable
strict
set search_path = ''
as $$
  select (p_instant at time zone 'Europe/Lisbon')::date;
$$;

-- A task that fell due at this moment is overdue from 06:00 Lisbon the next morning.
create function private.overdue_from(p_due_moment timestamptz)
returns timestamptz
language sql
immutable
strict
set search_path = ''
as $$
  select private.lisbon_wall_time(private.lisbon_date(p_due_moment) + 1, 6);
$$;

create function private.task_status(
  p_now timestamptz,
  p_due_at timestamptz,
  p_warn_at timestamptz,
  p_due_hours numeric,
  p_warn_hours numeric,
  p_current_hours numeric,
  p_hours_reached_at timestamptz
)
returns public.task_status
language plpgsql
immutable
set search_path = ''
as $$
declare
  reached timestamptz;
  due_moment timestamptz;
begin
  if p_due_hours is not null and p_current_hours is not null and p_current_hours >= p_due_hours then
    reached := coalesce(p_hours_reached_at, p_now);
  end if;
  due_moment := least(p_due_at, reached); -- least() ignores nulls

  if due_moment is not null and p_now >= private.overdue_from(due_moment) then
    return 'overdue';
  elsif due_moment is not null and p_now >= due_moment then
    return 'due';
  elsif (p_warn_at is not null and p_now >= p_warn_at)
     or (p_warn_hours is not null and p_current_hours is not null and p_current_hours >= p_warn_hours) then
    return 'due_soon';
  end if;
  return 'scheduled';
end;
$$;

-- The machine's latest operating hours. No readings exist yet: #58 replaces this with the
-- latest reading from hour_readings.
create function private.current_machine_hours(p_machine_id uuid)
returns numeric
language sql
stable
set search_path = ''
as $$
  select null::numeric;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Cycle functions (security definer: tasks have no direct write grants)
-- ─────────────────────────────────────────────────────────────────────────────

-- Recomputes one open task's due and warning points from its plan and cycle start, then its
-- status. Used on open, on plan changes, on new hours and by the 15-minute refresh.
create function private.schedule_task(p_task_id uuid, p_now timestamptz default now())
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  t public.tasks%rowtype;
  p public.plans%rowtype;
  hours numeric;
  start_hours numeric;
  due_date date;
  v_due_at timestamptz;
  v_warn_at timestamptz;
  v_due_hours numeric;
  v_warn_hours numeric;
  v_reached timestamptz;
begin
  select * into t from public.tasks where id = p_task_id for update;
  if not found or t.status in ('done', 'cancelled') then
    return;
  end if;
  select * into p from public.plans where id = t.plan_id;

  hours := private.current_machine_hours(t.machine_id);
  -- The first reading after the cycle started becomes its starting hours.
  start_hours := coalesce(t.cycle_start_hours, hours);

  if p.interval_days is not null then
    due_date := private.lisbon_date(t.cycle_start_at) + p.interval_days;
    v_due_at := private.lisbon_wall_time(due_date);
    if p.warn_days is not null then
      v_warn_at := private.lisbon_wall_time(due_date - p.warn_days);
    end if;
  end if;

  v_due_hours := start_hours + p.interval_hours;
  v_warn_hours := v_due_hours - p.warn_hours;

  if v_due_hours is not null and hours is not null and hours >= v_due_hours then
    -- Keep the original moment while the target is unchanged.
    v_reached := case when t.due_hours = v_due_hours then t.hours_reached_at end;
    v_reached := coalesce(v_reached, p_now);
  end if;

  update public.tasks
  set cycle_start_hours = start_hours,
      due_at = v_due_at,
      warn_at = v_warn_at,
      due_hours = v_due_hours,
      warn_hours = v_warn_hours,
      hours_reached_at = v_reached,
      status = private.task_status(p_now, v_due_at, v_warn_at, v_due_hours, v_warn_hours, hours, v_reached)
  where id = p_task_id;
end;
$$;

-- Opens a cycle for a machine and plan. Returns the new task, or the open one if it exists.
create function private.open_cycle(
  p_machine_id uuid,
  p_plan_id uuid,
  p_start_at timestamptz,
  p_start_hours numeric default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  task_id uuid;
begin
  insert into public.tasks (machine_id, plan_id, cycle_start_at, cycle_start_hours)
  values (p_machine_id, p_plan_id, p_start_at, p_start_hours)
  on conflict (machine_id, plan_id) where status in ('scheduled', 'due_soon', 'due', 'overdue')
  do nothing
  returning id into task_id;

  if task_id is null then
    select t.id into task_id from public.tasks t
    where t.machine_id = p_machine_id and t.plan_id = p_plan_id
      and t.status in ('scheduled', 'due_soon', 'due', 'overdue');
    return task_id;
  end if;

  perform private.schedule_task(task_id);
  return task_id;
end;
$$;

-- Closes a task with a log and opens the next cycle from the log's recorded time and hours.
-- Called by the log function in M4. Returns the next task, or null when the plan or machine is
-- no longer active.
create function private.complete_task(
  p_task_id uuid,
  p_log_id uuid,
  p_recorded_at timestamptz,
  p_hours numeric default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  t public.tasks%rowtype;
begin
  select * into t from public.tasks where id = p_task_id for update;
  if not found then
    raise exception 'task % not found', p_task_id using errcode = 'P0002';
  end if;
  if t.status in ('done', 'cancelled') then
    raise exception 'task % is already closed', p_task_id using errcode = '55000';
  end if;

  update public.tasks
  set status = 'done', done_log_id = p_log_id, closed_at = p_recorded_at
  where id = p_task_id;

  if exists (select 1 from public.plans p where p.id = t.plan_id and p.is_active)
     and exists (select 1 from public.machines m where m.id = t.machine_id and m.is_active) then
    return private.open_cycle(t.machine_id, t.plan_id, p_recorded_at, p_hours);
  end if;
  return null;
end;
$$;

-- Refreshes every open task's status (and picks up new hours). pg_cron runs it every 15 minutes
-- and at the 06:00 Lisbon sweep. Returns how many tasks changed status.
create function private.refresh_task_states(p_now timestamptz default now())
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  changed integer := 0;
  r record;
  before_status public.task_status;
  after_status public.task_status;
begin
  for r in
    select t.id, t.status from public.tasks t
    where t.status in ('scheduled', 'due_soon', 'due', 'overdue')
  loop
    before_status := r.status;
    perform private.schedule_task(r.id, p_now);
    select t.status into after_status from public.tasks t where t.id = r.id;
    if after_status is distinct from before_status then
      changed := changed + 1;
    end if;
  end loop;
  return changed;
end;
$$;

revoke all on function private.schedule_task(uuid, timestamptz) from public;
revoke all on function private.open_cycle(uuid, uuid, timestamptz, numeric) from public;
revoke all on function private.complete_task(uuid, uuid, timestamptz, numeric) from public;
revoke all on function private.refresh_task_states(timestamptz) from public;

-- ─────────────────────────────────────────────────────────────────────────────
-- Triggers: machines and plans keep their tasks in step
-- ─────────────────────────────────────────────────────────────────────────────

create function private.cancel_open_tasks(p_machine_id uuid, p_plan_id uuid)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.tasks
  set status = 'cancelled', closed_at = now()
  where status in ('scheduled', 'due_soon', 'due', 'overdue')
    and (p_machine_id is null or machine_id = p_machine_id)
    and (p_plan_id is null or plan_id = p_plan_id);
$$;
revoke all on function private.cancel_open_tasks(uuid, uuid) from public;

create function private.machines_sync_tasks()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  plan_row record;
begin
  if tg_op = 'UPDATE' and old.is_active
     and (not new.is_active or new.template_id <> old.template_id) then
    perform private.cancel_open_tasks(new.id, null);
  end if;

  if new.is_active
     and (tg_op = 'INSERT' or not old.is_active or new.template_id <> old.template_id) then
    for plan_row in
      select p.id from public.plans p where p.template_id = new.template_id and p.is_active
    loop
      perform private.open_cycle(new.id, plan_row.id, now());
    end loop;
  end if;
  return null;
end;
$$;

create trigger machines_sync_tasks
after insert or update of is_active, template_id on public.machines
for each row execute function private.machines_sync_tasks();

create function private.plans_guard_template()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.template_id <> old.template_id then
    raise exception 'a plan cannot move to another template' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger plans_guard_template
before update of template_id on public.plans
for each row execute function private.plans_guard_template();

create function private.plans_sync_tasks()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  if tg_op = 'UPDATE' and old.is_active and not new.is_active then
    perform private.cancel_open_tasks(null, new.id);
    return null;
  end if;

  if new.is_active and (tg_op = 'INSERT' or not old.is_active) then
    for r in
      select m.id from public.machines m where m.template_id = new.template_id and m.is_active
    loop
      perform private.open_cycle(r.id, new.id, now());
    end loop;
    return null;
  end if;

  -- Interval or warning changed: recompute every open task from its own cycle start, i.e. each
  -- machine's last maintenance (brief §4).
  if tg_op = 'UPDATE' and new.is_active
     and (new.interval_days, new.interval_hours, new.warn_days, new.warn_hours)
         is distinct from (old.interval_days, old.interval_hours, old.warn_days, old.warn_hours) then
    for r in
      select t.id from public.tasks t
      where t.plan_id = new.id and t.status in ('scheduled', 'due_soon', 'due', 'overdue')
    loop
      perform private.schedule_task(r.id);
    end loop;
  end if;
  return null;
end;
$$;

create trigger plans_sync_tasks
after insert or update on public.plans
for each row execute function private.plans_sync_tasks();

-- ─────────────────────────────────────────────────────────────────────────────
-- Privileges and RLS (brief §3): técnicos read their own tasks and tasks in granted sectors;
-- Team Lead and Consulta read all; nobody writes directly.
-- ─────────────────────────────────────────────────────────────────────────────

revoke all on public.tasks from anon, authenticated;
grant select on public.tasks to authenticated;
alter table public.tasks enable row level security;

create policy tasks_select_by_role on public.tasks
for select to authenticated
using (
  (select private.current_app_role()) in ('team_lead', 'consulta')
  or (
    (select private.current_app_role()) = 'tecnico'
    and (
      assigned_to = (select auth.uid())
      or exists (
        select 1 from public.machines m
        where m.id = tasks.machine_id and private.has_sector_access(m.sector_id)
      )
    )
  )
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Machine health (brief §9): worst open state per machine. Everyone active reads health,
-- including técnicos who can't read the tasks behind it, so it's a security definer function
-- that checks the caller is active rather than a view under task RLS.
-- Em atraso > A vencer (due or due soon) > Em dia; no open task = Sem plano.
-- ─────────────────────────────────────────────────────────────────────────────

create function public.machine_health(p_machine_ids uuid[] default null)
returns table (
  machine_id uuid,
  health text,
  open_tasks integer,
  next_due_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    m.id,
    case
      when bool_or(t.status = 'overdue') then 'overdue'
      when bool_or(t.status in ('due', 'due_soon')) then 'due_soon'
      when count(t.id) > 0 then 'ok'
      else 'no_plan'
    end,
    count(t.id)::integer,
    min(t.due_at)
  from public.machines m
  left join public.tasks t
    on t.machine_id = m.id and t.status in ('scheduled', 'due_soon', 'due', 'overdue')
  where (select private.is_active_user())
    and (p_machine_ids is null or m.id = any (p_machine_ids))
  group by m.id;
$$;

revoke all on function public.machine_health(uuid[]) from public, anon;
grant execute on function public.machine_health(uuid[]) to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- Jobs. pg_cron runs in UTC: 06:00 Lisbon is 06:00 UTC in winter and 05:00 UTC in summer, so
-- the sweep runs at both; the refresh is idempotent, so the extra run changes nothing.
-- ─────────────────────────────────────────────────────────────────────────────

select cron.schedule('refresh-task-states', '*/15 * * * *', $$select private.refresh_task_states()$$);
select cron.schedule('overdue-sweep', '0 5,6 * * *', $$select private.refresh_task_states()$$);
