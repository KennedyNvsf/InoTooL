-- Add machine (ticket #62, Figma TL-07 155:2785, brief §3, ADR-003).
-- One transaction creates the machine, its first operating-hours reading and its first task per
-- active plan of its model. By default every plan starts today («Começar os planos hoje»); the
-- Team Lead may instead give each plan's last maintenance (a date for day-based plans, the
-- counter for hour-based ones), so a machine already on the floor keeps its real deadlines.
-- Guide: docs/guides/floor-model.md

create function public.create_machine(
  p_sector_id uuid,
  p_area_id uuid,
  p_template_id uuid,
  p_name text,
  p_hours numeric default null,
  -- [{ "plan_id": uuid, "last_date": "YYYY-MM-DD" | null, "last_hours": number | null }]
  p_starts jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_today date := private.lisbon_date(now());
  v_machine_id uuid;
  v_position integer;
  plan_row record;
  start_row jsonb;
  v_last_date date;
  v_last_hours numeric;
  r record;
begin
  if not private.is_team_lead() then
    raise exception 'only the Team Lead adds machines' using errcode = '42501';
  end if;
  if char_length(v_name) not between 1 and 40 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;
  if p_hours is not null and (p_hours < 0 or p_hours >= 10000000) then
    raise exception 'invalid_hours' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.plans p
    where p.template_id = p_template_id and p.is_active and p.interval_hours is not null
  ) and p_hours is null then
    raise exception 'hours_required' using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(p_starts, '[]'::jsonb)) <> 'array' then
    raise exception 'invalid_starts' using errcode = '22023';
  end if;

  select coalesce(max(m.position), 0) + 1 into v_position
  from public.machines m where m.working_area_id = p_area_id;

  -- Unique (area, name) → 23505; area not in the sector or model not in the sector → 23503.
  -- The machines_sync_tasks trigger opens one task per active plan, starting now.
  insert into public.machines (name, sector_id, working_area_id, template_id, position, created_by)
  values (v_name, p_sector_id, p_area_id, p_template_id, v_position, (select auth.uid()))
  returning id into v_machine_id;

  -- Last maintenance per plan, when given: every active plan of the model must be listed.
  if jsonb_array_length(coalesce(p_starts, '[]'::jsonb)) > 0 then
    for plan_row in
      select p.id, p.interval_days, p.interval_hours
      from public.plans p
      where p.template_id = p_template_id and p.is_active
    loop
      start_row := null;
      select s into start_row
      from jsonb_array_elements(p_starts) s
      where s ->> 'plan_id' = plan_row.id::text
      limit 1;
      if start_row is null then
        raise exception 'missing_start' using errcode = '22023';
      end if;

      v_last_date := nullif(start_row ->> 'last_date', '')::date;
      v_last_hours := nullif(start_row ->> 'last_hours', '')::numeric;
      if plan_row.interval_days is not null and v_last_date is null then
        raise exception 'missing_start' using errcode = '22023';
      end if;
      if plan_row.interval_hours is not null and v_last_hours is null then
        raise exception 'missing_start' using errcode = '22023';
      end if;
      if v_last_date is not null and v_last_date > v_today then
        raise exception 'start_in_future' using errcode = '22023';
      end if;
      if v_last_hours is not null and (v_last_hours < 0 or v_last_hours > p_hours) then
        raise exception 'start_above_hours' using errcode = '22023';
      end if;

      update public.tasks t
      set cycle_start_at = case
            when v_last_date is null then t.cycle_start_at
            else private.lisbon_wall_time(v_last_date)
          end,
          cycle_start_hours = v_last_hours
      where t.machine_id = v_machine_id
        and t.plan_id = plan_row.id
        and t.status in ('scheduled', 'due_soon', 'due', 'overdue');
    end loop;
  end if;

  -- The first reading reschedules the open tasks (hour_readings_reschedule); a task without its
  -- own starting hours starts from this reading.
  if p_hours is not null then
    insert into public.hour_readings (machine_id, reading, read_at, source, recorded_by)
    values (v_machine_id, p_hours, now(), 'manual', (select auth.uid()));
  end if;

  -- Covers models without hour-based plans (no reading) and the starts set above.
  for r in
    select t.id from public.tasks t
    where t.machine_id = v_machine_id and t.status in ('scheduled', 'due_soon', 'due', 'overdue')
  loop
    perform private.schedule_task(r.id);
  end loop;

  return v_machine_id;
end;
$$;

revoke all on function public.create_machine(uuid, uuid, uuid, text, numeric, jsonb) from public, anon;
grant execute on function public.create_machine(uuid, uuid, uuid, text, numeric, jsonb) to authenticated;
