-- Archive, restore and delete machines (ticket #79; agreed with the lead on 15 Dec 2026).
-- Archive is the normal way a machine leaves the floor: it stops showing in lists and health,
-- its open tasks are cancelled (machines_sync_tasks), and its history stays. Restore brings it
-- back with new cycles from today. Delete is only for a machine added by mistake: refused once
-- any maintenance was done on it. An archived machine frees its name in the area.
-- Guide: docs/guides/floor-model.md

alter table public.machines
  add column archived_at timestamptz,
  add column archived_by uuid references public.profiles (id) on delete set null;
update public.machines set archived_at = updated_at where not is_active;
alter table public.machines
  add constraint machines_archived_when_inactive check ((archived_at is null) = is_active);
create index machines_archived_by_idx on public.machines (archived_by);

-- Any change of is_active, by these functions or a direct Team Lead update, keeps the archive
-- fields in step.
create function private.machines_stamp_archive()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_active is distinct from old.is_active then
    if new.is_active then
      new.archived_at := null;
      new.archived_by := null;
    else
      new.archived_at := coalesce(new.archived_at, now());
      new.archived_by := coalesce(new.archived_by, (select auth.uid()));
    end if;
  end if;
  return new;
end;
$$;

create trigger machines_stamp_archive
before update of is_active on public.machines
for each row execute function private.machines_stamp_archive();

-- Names are unique among the machines on the floor only.
alter table public.machines drop constraint machines_area_name_key;
create unique index machines_area_name_active_key
  on public.machines (working_area_id, name) where is_active;

-- ─────────────────────────────────────────────────────────────────────────────
-- Readings stay append-only, except when delete_machine removes a machine added by mistake.
-- The bypass is a transaction-local setting only that function sets; nobody else holds a
-- delete privilege on hour_readings in the first place.
-- ─────────────────────────────────────────────────────────────────────────────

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
  raise exception 'hour readings are append-only' using errcode = '42501';
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Functions (security definer, Team Lead only)
-- ─────────────────────────────────────────────────────────────────────────────

create function public.archive_machine(p_machine_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not private.is_team_lead() then
    raise exception 'only the Team Lead archives machines' using errcode = '42501';
  end if;
  update public.machines
  set is_active = false, archived_at = now(), archived_by = (select auth.uid())
  where id = p_machine_id and is_active;
  if not found then
    raise exception 'machine not found' using errcode = 'P0002';
  end if;
end;
$$;

create function public.restore_machine(p_machine_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not private.is_team_lead() then
    raise exception 'only the Team Lead restores machines' using errcode = '42501';
  end if;
  -- A machine on the floor with the same name in the area → 23505 from the unique index.
  update public.machines
  set is_active = true, archived_at = null, archived_by = null
  where id = p_machine_id and not is_active;
  if not found then
    raise exception 'machine not found' using errcode = 'P0002';
  end if;
end;
$$;

-- Whether a machine may still be deleted: no maintenance was ever done on it. M4 adds logs,
-- which close tasks, so a done task is the record of maintenance until then and after.
create function private.machine_has_history(p_machine_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.tasks t where t.machine_id = p_machine_id and t.status = 'done'
  );
$$;
revoke all on function private.machine_has_history(uuid) from public;

create function public.can_delete_machine(p_machine_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.is_team_lead())
    and exists (select 1 from public.machines m where m.id = p_machine_id)
    and not private.machine_has_history(p_machine_id);
$$;

create function public.delete_machine(p_machine_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not private.is_team_lead() then
    raise exception 'only the Team Lead deletes machines' using errcode = '42501';
  end if;
  perform 1 from public.machines where id = p_machine_id for update;
  if not found then
    raise exception 'machine not found' using errcode = 'P0002';
  end if;
  if private.machine_has_history(p_machine_id) then
    raise exception 'machine_has_history' using errcode = '55000';
  end if;

  perform set_config('inotool.deleting_machine', p_machine_id::text, true);
  delete from public.hour_readings where machine_id = p_machine_id;
  perform set_config('inotool.deleting_machine', '', true);
  delete from public.tasks where machine_id = p_machine_id;
  delete from public.machines where id = p_machine_id;
end;
$$;

revoke all on function public.archive_machine(uuid) from public, anon;
revoke all on function public.restore_machine(uuid) from public, anon;
revoke all on function public.can_delete_machine(uuid) from public, anon;
revoke all on function public.delete_machine(uuid) from public, anon;
grant execute on function public.archive_machine(uuid) to authenticated;
grant execute on function public.restore_machine(uuid) to authenticated;
grant execute on function public.can_delete_machine(uuid) to authenticated;
grant execute on function public.delete_machine(uuid) to authenticated;
