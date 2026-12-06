-- Machine templates, versioned fields and plans (ticket #55, brief §4, §9, ADR-009).
-- A template is a machine model in a sector. Its log fields are versioned: every change
-- publishes a new version and saved logs keep the version they were written with. Plans say
-- how often maintenance is due: by days, by operating hours, or both (whichever comes first),
-- each with its own warning window. Everyone active reads; only the Team Lead writes.
-- Guide: docs/guides/floor-model.md

create table public.machine_templates (
  id uuid primary key default gen_random_uuid(),
  sector_id uuid not null references public.sectors (id) on delete restrict,
  model_name text not null check (char_length(btrim(model_name)) between 1 and 80),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint machine_templates_sector_model_key unique (sector_id, model_name)
);
create index machine_templates_created_by_idx on public.machine_templates (created_by);

create trigger machine_templates_set_updated_at
before update on public.machine_templates
for each row execute function private.set_updated_at();

-- Fields are validated by the shared Zod schema (packages/validation/src/template-fields.ts)
-- before publishing; the database keeps the shape it can check cheaply.
create table public.template_versions (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.machine_templates (id) on delete cascade,
  version integer not null check (version >= 1),
  fields jsonb not null check (jsonb_typeof(fields) = 'array'),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint template_versions_template_version_key unique (template_id, version)
);
create index template_versions_created_by_idx on public.template_versions (created_by);

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.machine_templates (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  interval_days integer check (interval_days between 1 and 3650),
  interval_hours integer check (interval_hours between 1 and 1000000),
  warn_days integer check (warn_days >= 0),
  warn_hours integer check (warn_hours >= 0),
  is_active boolean not null default true,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint plans_interval_required check (interval_days is not null or interval_hours is not null),
  -- A warning belongs to its interval and is shorter than it.
  constraint plans_warn_days_fits check (
    warn_days is null or (interval_days is not null and warn_days < interval_days)
  ),
  constraint plans_warn_hours_fits check (
    warn_hours is null or (interval_hours is not null and warn_hours < interval_hours)
  )
);
create index plans_template_id_idx on public.plans (template_id);

create trigger plans_set_updated_at
before update on public.plans
for each row execute function private.set_updated_at();

-- ─────────────────────────────────────────────────────────────────────────────
-- Privileges and RLS: everyone active reads (the log form is built from these); the Team Lead
-- writes templates and plans directly; versions are only added through the function below.
-- ─────────────────────────────────────────────────────────────────────────────

revoke all on public.machine_templates, public.template_versions, public.plans
from anon, authenticated;
grant select on public.machine_templates, public.template_versions, public.plans to authenticated;
grant insert, update, delete on public.machine_templates, public.plans to authenticated;

alter table public.machine_templates enable row level security;
alter table public.template_versions enable row level security;
alter table public.plans enable row level security;

create policy machine_templates_select_active on public.machine_templates
for select to authenticated using ((select private.is_active_user()));
create policy machine_templates_write_team_lead on public.machine_templates
for all to authenticated
using ((select private.is_team_lead()))
with check ((select private.is_team_lead()));

create policy template_versions_select_active on public.template_versions
for select to authenticated using ((select private.is_active_user()));

create policy plans_select_active on public.plans
for select to authenticated using ((select private.is_active_user()));
create policy plans_write_team_lead on public.plans
for all to authenticated
using ((select private.is_team_lead()))
with check ((select private.is_team_lead()));

-- ─────────────────────────────────────────────────────────────────────────────
-- publish_template_version: the next version of a template's fields, numbered in one
-- transaction (the template row is locked so two saves can't take the same number).
-- ─────────────────────────────────────────────────────────────────────────────

create function public.publish_template_version(p_template_id uuid, p_fields jsonb)
returns table (version_id uuid, version integer)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  next_version integer;
  new_id uuid;
begin
  if not private.is_team_lead() then
    raise exception 'only an active Team Lead can change template fields' using errcode = '42501';
  end if;
  if p_fields is null or jsonb_typeof(p_fields) <> 'array' then
    raise exception 'fields must be a JSON array' using errcode = '22023';
  end if;

  perform 1 from public.machine_templates t where t.id = p_template_id for update;
  if not found then
    raise exception 'template % not found', p_template_id using errcode = 'P0002';
  end if;

  select coalesce(max(v.version), 0) + 1 into next_version
  from public.template_versions v
  where v.template_id = p_template_id;

  insert into public.template_versions (template_id, version, fields, created_by)
  values (p_template_id, next_version, p_fields, (select auth.uid()))
  returning id into new_id;

  return query select new_id, next_version;
end;
$$;

revoke all on function public.publish_template_version(uuid, jsonb) from public, anon;
grant execute on function public.publish_template_version(uuid, jsonb) to authenticated;
