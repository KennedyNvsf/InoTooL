-- Operating-hour readings (ticket #58, brief §3, §9, ADR-010).
-- Append-only: a reading is never changed or deleted. The machine's current hours are the latest
-- reading by read_at. A manual reading below the latest earlier reading is rejected; MQTT
-- readings (phase 2) are deduplicated by external_id. Every new reading recalculates the
-- machine's open tasks, so hour-based deadlines move as the machine runs.
-- Guide: docs/guides/scheduling.md

create type public.hour_reading_source as enum ('manual', 'mqtt');

create table public.hour_readings (
  id uuid primary key default gen_random_uuid(),
  machine_id uuid not null references public.machines (id) on delete restrict,
  reading numeric(12, 1) not null check (reading >= 0 and reading < 10000000),
  read_at timestamptz not null,
  source public.hour_reading_source not null default 'manual',
  recorded_by uuid references public.profiles (id) on delete set null,
  -- The log the reading came with (M4 adds the foreign key with maintenance_logs).
  log_id uuid,
  -- MQTT message id: the same message never counts twice.
  external_id text unique check (char_length(external_id) between 1 and 200),
  created_at timestamptz not null default now(),
  constraint hour_readings_manual_has_author check (source <> 'manual' or recorded_by is not null)
);
create index hour_readings_machine_read_at_idx on public.hour_readings (machine_id, read_at desc);
create index hour_readings_recorded_by_idx on public.hour_readings (recorded_by);

-- ─────────────────────────────────────────────────────────────────────────────
-- Rules
-- ─────────────────────────────────────────────────────────────────────────────

create function private.hour_readings_check()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  previous numeric;
begin
  if new.source = 'manual' then
    select r.reading into previous
    from public.hour_readings r
    where r.machine_id = new.machine_id and r.read_at <= new.read_at
    order by r.read_at desc, r.created_at desc
    limit 1;
    if previous is not null and new.reading < previous then
      raise exception 'hours_below_previous'
        using errcode = '23514', detail = format('previous reading %s', previous);
    end if;
  end if;
  return new;
end;
$$;

create trigger hour_readings_check
before insert on public.hour_readings
for each row execute function private.hour_readings_check();

create function private.hour_readings_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'hour readings are append-only' using errcode = '42501';
end;
$$;

create trigger hour_readings_append_only
before update or delete on public.hour_readings
for each row execute function private.hour_readings_append_only();

-- The machine's latest hours (replaces the placeholder from the scheduling migration).
create or replace function private.current_machine_hours(p_machine_id uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select r.reading
  from public.hour_readings r
  where r.machine_id = p_machine_id
  order by r.read_at desc, r.created_at desc
  limit 1;
$$;
revoke all on function private.current_machine_hours(uuid) from public;

-- schedule_task, now dating «hours reached» from the readings themselves: the earliest reading in
-- this cycle at or above the target. Correct for late (offline) readings too.
create or replace function private.schedule_task(p_task_id uuid, p_now timestamptz default now())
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
    select min(r.read_at) into v_reached
    from public.hour_readings r
    where r.machine_id = t.machine_id
      and r.reading >= v_due_hours
      and r.read_at >= t.cycle_start_at;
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
revoke all on function private.schedule_task(uuid, timestamptz) from public;

-- Any new reading recalculates the machine's open tasks.
create function private.hour_readings_reschedule()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  for r in
    select t.id from public.tasks t
    where t.machine_id = new.machine_id and t.status in ('scheduled', 'due_soon', 'due', 'overdue')
  loop
    perform private.schedule_task(r.id);
  end loop;
  return null;
end;
$$;

create trigger hour_readings_reschedule
after insert on public.hour_readings
for each row execute function private.hour_readings_reschedule();

-- ─────────────────────────────────────────────────────────────────────────────
-- record_hours_reading: a standalone manual reading (brief §3): the Team Lead on any machine; a
-- técnico on machines in granted sectors or with a task assigned to them; Consulta never.
-- ─────────────────────────────────────────────────────────────────────────────

create function public.record_hours_reading(
  p_machine_id uuid,
  p_reading numeric,
  p_read_at timestamptz default now()
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_role public.app_role := private.current_app_role();
  machine_sector uuid;
  reading_id uuid;
begin
  select m.sector_id into machine_sector
  from public.machines m
  where m.id = p_machine_id and m.is_active;
  if not found then
    raise exception 'machine not found' using errcode = 'P0002';
  end if;

  if v_role is null or v_role = 'consulta'
     or (v_role = 'tecnico'
         and not private.has_sector_access(machine_sector)
         and not exists (
           select 1 from public.tasks t
           where t.machine_id = p_machine_id
             and t.assigned_to = (select auth.uid())
             and t.status in ('scheduled', 'due_soon', 'due', 'overdue')
         )) then
    raise exception 'not allowed to record hours on this machine' using errcode = '42501';
  end if;

  -- A few minutes of clock difference between devices is fine; the future is not.
  if p_read_at > now() + interval '5 minutes' then
    raise exception 'read_at is in the future' using errcode = '22007';
  end if;

  insert into public.hour_readings (machine_id, reading, read_at, source, recorded_by)
  values (p_machine_id, p_reading, p_read_at, 'manual', (select auth.uid()))
  returning id into reading_id;
  return reading_id;
end;
$$;

revoke all on function public.record_hours_reading(uuid, numeric, timestamptz) from public, anon;
grant execute on function public.record_hours_reading(uuid, numeric, timestamptz) to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- Privileges and RLS: everyone active reads (hours show beside health); writes only through the
-- function above (and the log function in M4).
-- ─────────────────────────────────────────────────────────────────────────────

revoke all on public.hour_readings from anon, authenticated;
grant select on public.hour_readings to authenticated;
alter table public.hour_readings enable row level security;

create policy hour_readings_select_active on public.hour_readings
for select to authenticated using ((select private.is_active_user()));
