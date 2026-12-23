-- Task notifications (ticket #95, brief §11, ADR-007, Figma N-01 71:4 and N-02 71:51).
-- A change to a task writes its emails into the outbox (#24) in the same transaction:
--   task_assigned  when an open task gets a (new) assignee, unless they assigned it to themselves;
--   task_due_soon  when an open task enters "a vencer" (or reaches "due" without passing it),
--                  to the assignee;
--   task_overdue   when it becomes "em atraso" (the 06:00 sweep), to the assignee, with a copy to
--                  every active Team Lead.
-- An unassigned task sends no due-soon email and only the Team Lead copy when overdue: the
-- técnicos with sector access see it in «No meu setor», and the Resend Free daily cap (100)
-- leaves no room to email everyone (brief §24).
-- Dedupe keys name the task (and the assignee for assignments), so the 15-minute recompute and
-- the 05:00/06:00 UTC sweeps never send the same email twice. The pg_cron dispatcher backstop
-- (every 5 minutes) sends rows written here.
-- Guide: docs/guides/notifications.md

-- ─────────────────────────────────────────────────────────────────────────────
-- The payload every task email renders from (packages/emails, task templates).
-- ─────────────────────────────────────────────────────────────────────────────

create function private.task_email_payload(p_task_id uuid, p_assigned_by uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'taskId', t.id,
    'title', p.name,
    'machineLabel', wa.short_code || ' · ' || m.name,
    'intervalDays', p.interval_days,
    'intervalHours', p.interval_hours,
    'dueAt', t.due_at,
    'dueHours', t.due_hours,
    'assignedBy', (select a.full_name from public.profiles a where a.id = p_assigned_by)
  )
  from public.tasks t
  join public.plans p on p.id = t.plan_id
  join public.machines m on m.id = t.machine_id
  join public.working_areas wa on wa.id = m.working_area_id
  where t.id = p_task_id;
$$;
revoke all on function private.task_email_payload(uuid, uuid) from public;

-- Writes one task email, if the recipient is active and hasn't turned email off.
create function private.notify_task(
  p_task_id uuid,
  p_event text,
  p_recipient_id uuid,
  p_dedupe_key text,
  p_assigned_by uuid default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.profiles pr
    where pr.id = p_recipient_id and pr.is_active
      and coalesce((select np.email_enabled from public.notification_prefs np
                    where np.profile_id = pr.id), true)
  ) then
    return;
  end if;
  perform public.enqueue_notification(
    p_event, p_dedupe_key, p_recipient_id, 'email',
    private.task_email_payload(p_task_id, p_assigned_by)
  );
end;
$$;
revoke all on function private.notify_task(uuid, text, uuid, text, uuid) from public;

-- ─────────────────────────────────────────────────────────────────────────────
-- The trigger: runs after the row is written, so the payload reads the task as saved.
-- ─────────────────────────────────────────────────────────────────────────────

create function private.tasks_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  lead record;
  entered_due_soon boolean;
begin
  if new.status not in ('scheduled', 'due_soon', 'due', 'overdue') then
    return null;
  end if;

  if new.assigned_to is not null
     and (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to)
     and new.assigned_to is distinct from actor then
    perform private.notify_task(
      new.id, 'task_assigned', new.assigned_to,
      'task_assigned:' || new.id || ':' || new.assigned_to, actor
    );
  end if;

  entered_due_soon := new.status in ('due_soon', 'due')
    and (tg_op = 'INSERT' or old.status = 'scheduled');
  if entered_due_soon and new.assigned_to is not null then
    perform private.notify_task(new.id, 'task_due_soon', new.assigned_to, 'task_due_soon:' || new.id);
  end if;

  if new.status = 'overdue' and (tg_op = 'INSERT' or old.status <> 'overdue') then
    if new.assigned_to is not null then
      perform private.notify_task(new.id, 'task_overdue', new.assigned_to, 'task_overdue:' || new.id);
    end if;
    for lead in
      select pr.id from public.profiles pr
      where pr.role = 'team_lead' and pr.is_active and pr.id is distinct from new.assigned_to
    loop
      perform private.notify_task(new.id, 'task_overdue', lead.id, 'task_overdue:' || new.id);
    end loop;
  end if;

  return null;
end;
$$;
revoke all on function private.tasks_notify() from public;

create trigger tasks_notify
after insert or update of status, assigned_to on public.tasks
for each row execute function private.tasks_notify();
