-- Voiding a log and reviewing logs (ticket #112, brief §3, ADR-005, ADR-008, Figma TL-15/TL-16).
--
-- Void: a Team Lead marks a log voided with a reason. The log stays (history), its counter
-- reading stops counting, and the schedule goes back to what it was without it:
--   - the log closed its task and another valid log exists on that task (an extra log that
--     arrived later): that log becomes the one that closed it, and the next cycle restarts from it;
--   - it closed its task and no other log exists: the task reopens with its previous deadline and
--     the cycle it opened is cancelled (refused if that cycle already has a valid log or is done:
--     void that log first);
--   - it didn't close the task (an extra log): only the log and its reading change.
-- The author is told («Registo anulado», design request R7) by email, and push if on.
--
-- Review (TL-15): logs that need a Team Lead's look are extra logs (offline conflicts, ADR-008)
-- and logs made in a session someone disputed with «Não fui eu» (ADR-005). They stay on the list
-- until marked reviewed, corrected by a Team Lead, or voided.
-- Guide: docs/guides/logging-and-sync.md

-- ─────────────────────────────────────────────────────────────────────────────
-- Readings from a voided log stop counting
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.hour_readings add column voided_at timestamptz;
comment on column public.hour_readings.voided_at is
  'Set when the log it came from is voided (#112): kept for history, ignored by every rule.';

-- Append-only, with two narrow exceptions, each opened by a transaction-local setting that only
-- one function sets: deleting a machine without history (#79), and voiding a log's reading.
create or replace function private.hour_readings_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE'
     and current_setting('inotool.deleting_machine', true) = old.machine_id::text then
    return old;
  end if;
  if tg_op = 'UPDATE'
     and current_setting('inotool.voiding_log', true) = old.log_id::text
     and old.voided_at is null and new.voided_at is not null
     and (new.machine_id, new.reading, new.read_at, new.source, new.log_id)
         is not distinct from (old.machine_id, old.reading, old.read_at, old.source, old.log_id) then
    return new;
  end if;
  raise exception 'hour readings are append-only' using errcode = '42501';
end;
$$;

create or replace function private.hour_readings_check()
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
    where r.machine_id = new.machine_id and r.read_at <= new.read_at and r.voided_at is null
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

create or replace function private.current_machine_hours(p_machine_id uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select r.reading
  from public.hour_readings r
  where r.machine_id = p_machine_id and r.voided_at is null
  order by r.read_at desc, r.created_at desc
  limit 1;
$$;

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
      and r.voided_at is null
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

-- ─────────────────────────────────────────────────────────────────────────────
-- «Registo anulado» to the author
-- ─────────────────────────────────────────────────────────────────────────────

create function private.notify_log_voided(p_log_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_log public.maintenance_logs%rowtype;
  v_email boolean;
  v_push boolean;
  v_payload jsonb;
begin
  select * into v_log from public.maintenance_logs l where l.id = p_log_id;
  if not found or v_log.author_id = v_log.voided_by then
    return;
  end if;

  select coalesce(np.email_enabled, true),
         coalesce(np.push_enabled, false)
           and exists (select 1 from public.push_subscriptions s where s.profile_id = pr.id)
  into v_email, v_push
  from public.profiles pr
  left join public.notification_prefs np on np.profile_id = pr.id
  where pr.id = v_log.author_id and pr.is_active;
  if not found or not (v_email or v_push) then
    return;
  end if;

  select jsonb_build_object(
    'logId', v_log.id,
    'taskId', v_log.task_id,
    'title', p.name,
    'machineLabel', wa.short_code || ' · ' || m.name,
    'recordedAt', v_log.recorded_at,
    'reason', v_log.void_reason,
    'voidedBy', (select a.full_name from public.profiles a where a.id = v_log.voided_by)
  )
  into v_payload
  from public.plans p, public.machines m
  join public.working_areas wa on wa.id = m.working_area_id
  where p.id = v_log.plan_id and m.id = v_log.machine_id;

  if v_email then
    perform public.enqueue_notification('log_voided', 'log_voided:' || v_log.id, v_log.author_id, 'email', v_payload);
  end if;
  if v_push then
    perform public.enqueue_notification('log_voided', 'log_voided:' || v_log.id, v_log.author_id, 'push', v_payload);
  end if;
end;
$$;
revoke all on function private.notify_log_voided(uuid) from public;

-- ─────────────────────────────────────────────────────────────────────────────
-- void_log
-- ─────────────────────────────────────────────────────────────────────────────

create function public.void_log(p_log_id uuid, p_reason text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  v_reason text := btrim(coalesce(p_reason, ''));
  v_log public.maintenance_logs%rowtype;
  v_task public.tasks%rowtype;
  v_next uuid;
  v_next_status public.task_status;
  v_replacement public.maintenance_logs%rowtype;
  r record;
begin
  if not private.is_team_lead() then
    raise exception 'only a Team Lead voids logs' using errcode = '42501';
  end if;
  if char_length(v_reason) < 3 or char_length(v_reason) > 500 then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  select * into v_log from public.maintenance_logs l where l.id = p_log_id for update;
  if not found then
    raise exception 'log not found' using errcode = 'P0002';
  end if;
  if v_log.voided_at is not null then
    return;
  end if;

  update public.maintenance_logs
  set voided_at = now(), voided_by = me, void_reason = v_reason
  where id = v_log.id;

  perform set_config('inotool.voiding_log', v_log.id::text, true);
  update public.hour_readings set voided_at = now() where log_id = v_log.id and voided_at is null;
  perform set_config('inotool.voiding_log', '', true);

  select * into v_task from public.tasks t where t.done_log_id = v_log.id for update;
  if found then
    -- The cycle this log opened: complete_task starts it at the closing log's recorded time.
    select t.id, t.status into v_next, v_next_status from public.tasks t
    where t.machine_id = v_task.machine_id and t.plan_id = v_task.plan_id
      and t.id <> v_task.id and t.status <> 'cancelled'
      and t.cycle_start_at = v_log.recorded_at
    limit 1
    for update;

    -- The first other valid log to reach the server takes its place (ADR-008).
    select * into v_replacement from public.maintenance_logs l
    where l.task_id = v_task.id and l.id <> v_log.id and l.voided_at is null
    order by l.received_at, l.id
    limit 1;

    if found then
      update public.maintenance_logs set is_extra = false where id = v_replacement.id;
      update public.tasks
      set done_log_id = v_replacement.id, closed_at = v_replacement.recorded_at
      where id = v_task.id;
      -- Still open: it restarts from the log that now closed the task. Done: it is history.
      if v_next is not null and v_next_status <> 'done' then
        update public.tasks
        set cycle_start_at = v_replacement.recorded_at,
            cycle_start_hours = v_replacement.hours_reading
        where id = v_next;
      end if;
    else
      if v_next is not null then
        if v_next_status = 'done' or exists (select 1 from public.maintenance_logs l
                   where l.task_id = v_next and l.voided_at is null) then
          raise exception 'next_cycle_has_logs' using errcode = '55000';
        end if;
        update public.tasks set status = 'cancelled', closed_at = now() where id = v_next;
      end if;
      update public.tasks
      set status = 'scheduled', done_log_id = null, closed_at = null
      where id = v_task.id;
    end if;
  end if;

  -- The reading is gone, and a task may be open again: recompute the machine's open tasks.
  for r in
    select t.id from public.tasks t
    where t.machine_id = v_log.machine_id and t.status in ('scheduled', 'due_soon', 'due', 'overdue')
  loop
    perform private.schedule_task(r.id);
  end loop;

  perform private.notify_log_voided(v_log.id);
end;
$$;

revoke all on function public.void_log(uuid, text) from public, anon;
grant execute on function public.void_log(uuid, text) to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- Review (TL-15)
-- ─────────────────────────────────────────────────────────────────────────────

-- A session someone disputed with «Não fui eu»: the session the link was sent for.
create function private.is_disputed_session(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_session_id is not null and exists (
    select 1 from public.not_me_links k where k.session_id = p_session_id and k.used_at is not null
  );
$$;
revoke all on function private.is_disputed_session(uuid) from public;
grant execute on function private.is_disputed_session(uuid) to authenticated, service_role;

-- What a Team Lead still has to look at. security_invoker: the reader's own RLS applies (a Team
-- Lead reads every log; the screen is theirs).
create view public.logs_to_review
with (security_invoker = true)
as
select
  l.id,
  l.task_id,
  l.machine_id,
  l.plan_id,
  l.author_id,
  l.app_session_id,
  l.recorded_at,
  l.received_at,
  case when private.is_disputed_session(l.app_session_id) then 'not_me' else 'extra' end as reason
from public.maintenance_logs l
where l.voided_at is null
  and l.reviewed_at is null
  and (l.is_extra or private.is_disputed_session(l.app_session_id));

-- Supabase's default privileges give new relations to anon too: only signed-in people read it.
revoke all on public.logs_to_review from anon, authenticated;
grant select on public.logs_to_review to authenticated;

create index maintenance_logs_extra_unreviewed_idx on public.maintenance_logs (received_at)
  where is_extra and reviewed_at is null and voided_at is null;

create function public.mark_log_reviewed(p_log_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not private.is_team_lead() then
    raise exception 'only a Team Lead reviews logs' using errcode = '42501';
  end if;
  update public.maintenance_logs
  set reviewed_at = coalesce(reviewed_at, now()),
      reviewed_by = coalesce(reviewed_by, (select auth.uid()))
  where id = p_log_id;
  if not found then
    raise exception 'log not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.mark_log_reviewed(uuid) from public, anon;
grant execute on function public.mark_log_reviewed(uuid) to authenticated;

-- A Team Lead's correction counts as reviewing the log (TL-15 → TL-14).
create or replace function public.correct_log(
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
  me uuid := (select auth.uid());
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
  values (v_log.id, v_log."values", v_log.notes, v_log.duration_minutes, btrim(p_reason), me);

  update public.maintenance_logs
  set "values" = p_values,
      notes = nullif(btrim(p_notes), ''),
      duration_minutes = p_duration_minutes,
      reviewed_at = case when private.is_team_lead() then coalesce(reviewed_at, now()) else reviewed_at end,
      reviewed_by = case when private.is_team_lead() then coalesce(reviewed_by, me) else reviewed_by end
  where id = v_log.id;
end;
$$;
