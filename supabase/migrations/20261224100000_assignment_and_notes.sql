-- Assignment, task notes and machine notes (ticket #111, brief §3 and §9, Figma TL-04 and N-01).
--
-- Assigning: only through `assign_task`, which checks the role and the person in one place. A
-- Team Lead assigns an open task to an active técnico with access to the machine's sector, with
-- an optional note; the #95 trigger then queues N-01 (and push, #96) with the note and who
-- assigned it. Unassigning clears the note.
--
-- Machine notes and reminders: written by the Team Lead; read by the Team Lead, Consulta and
-- técnicos with access to the machine's sector. Who writes is brief §3's [A] assumption (Q3, not
-- yet answered by INOVAFIL): técnicos keep notes on their own logs only. `remind_at` is a date to
-- show on the machine (TL-02); no notification is sent for it (not in brief §11).
-- Guide: docs/guides/floor-model.md

-- ─────────────────────────────────────────────────────────────────────────────
-- Tasks: who assigned, when, and the note
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.tasks
  add column assigned_by uuid references public.profiles (id) on delete set null,
  add column assigned_at timestamptz,
  add column assignment_note text check (char_length(btrim(assignment_note)) between 1 and 500),
  add constraint tasks_assignment_complete check (
    assigned_to is not null or (assigned_by is null and assignment_note is null)
  );

create index tasks_assigned_by_idx on public.tasks (assigned_by);

comment on column public.tasks.assignment_note is
  'The Team Lead''s note when assigning (N-01 «Nota»). Cleared when the task is unassigned.';

create function public.assign_task(p_task_id uuid, p_assignee uuid, p_note text default null)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  v_task public.tasks%rowtype;
  v_sector uuid;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not private.is_team_lead() then
    raise exception 'only a Team Lead assigns tasks' using errcode = '42501';
  end if;

  select * into v_task from public.tasks t where t.id = p_task_id for update;
  if not found then
    raise exception 'task not found' using errcode = 'P0002';
  end if;
  if v_task.status not in ('scheduled', 'due_soon', 'due', 'overdue') then
    raise exception 'task_closed' using errcode = '22023';
  end if;

  if p_assignee is null then
    update public.tasks
    set assigned_to = null, assigned_by = null, assigned_at = null, assignment_note = null
    where id = p_task_id;
    return;
  end if;

  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'note_too_long' using errcode = '22023';
  end if;

  select m.sector_id into v_sector from public.machines m where m.id = v_task.machine_id;
  if not exists (
    select 1 from public.profiles p
    join public.sector_access sa on sa.profile_id = p.id and sa.sector_id = v_sector
    where p.id = p_assignee and p.role = 'tecnico' and p.is_active
  ) then
    raise exception 'assignee_not_allowed' using errcode = '22023';
  end if;

  update public.tasks
  set assigned_to = p_assignee, assigned_by = me, assigned_at = now(), assignment_note = v_note
  where id = p_task_id;
end;
$$;

revoke all on function public.assign_task(uuid, uuid, text) from public, anon;
grant execute on function public.assign_task(uuid, uuid, text) to authenticated;

-- N-01's payload gains the note (the «Nota» row). Older rows have no `note`: the template treats
-- it as absent.
create or replace function private.task_email_payload(p_task_id uuid, p_assigned_by uuid default null)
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
    'assignedBy', (select a.full_name from public.profiles a where a.id = p_assigned_by),
    'note', t.assignment_note
  )
  from public.tasks t
  join public.plans p on p.id = t.plan_id
  join public.machines m on m.id = t.machine_id
  join public.working_areas wa on wa.id = m.working_area_id
  where t.id = p_task_id;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Machine notes and reminders
-- ─────────────────────────────────────────────────────────────────────────────

create table public.machine_notes (
  id uuid primary key default gen_random_uuid(),
  machine_id uuid not null references public.machines (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  -- A reminder: the day it matters (shown on the machine, no notification).
  remind_at timestamptz,
  -- Done (a reminder) or no longer relevant (a note): kept, out of the machine's list.
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.machine_notes is
  'Team Lead notes and reminders on a machine (TL-02); técnicos with sector access read them.';

create index machine_notes_machine_idx on public.machine_notes (machine_id, created_at desc);
create index machine_notes_author_idx on public.machine_notes (author_id);
create index machine_notes_open_reminders_idx on public.machine_notes (remind_at)
  where remind_at is not null and done_at is null;

create trigger machine_notes_set_updated_at
before update on public.machine_notes
for each row execute function private.set_updated_at();

revoke all on public.machine_notes from anon, authenticated;
grant select, insert, update, delete on public.machine_notes to authenticated;

alter table public.machine_notes enable row level security;

create policy machine_notes_select on public.machine_notes
for select to authenticated
using (
  (select private.is_team_lead())
  or (select private.current_app_role()) = 'consulta'
  or coalesce(private.has_sector_access(
       (select m.sector_id from public.machines m where m.id = machine_id)), false)
);

create policy machine_notes_insert_team_lead on public.machine_notes
for insert to authenticated
with check ((select private.is_team_lead()) and author_id = (select auth.uid()));

create policy machine_notes_update_team_lead on public.machine_notes
for update to authenticated
using ((select private.is_team_lead()))
with check ((select private.is_team_lead()));

create policy machine_notes_delete_team_lead on public.machine_notes
for delete to authenticated
using ((select private.is_team_lead()));
