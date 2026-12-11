-- Guides by machine model (ticket #63, Figma TL-10 161:3246, brief §8, §13).
-- TL-10 draws a guide as part of a machine model («Fica disponível nas 14 máquinas deste
-- modelo»), linked to the plans whose tasks show it («Ligar aos planos»). The table from #56
-- held one guide per machine; no guide has been saved yet (no screen wrote them), so the table is
-- reshaped rather than migrated. PDFs now sit in the model's folder: "{template_id}/{uuid}.pdf".
-- Guide: docs/guides/floor-model.md

drop policy if exists guides_objects_insert_team_lead on storage.objects;
drop table public.guides;

-- A plan can be referenced together with its model, so a link can't cross models.
alter table public.plans add constraint plans_id_template_key unique (id, template_id);

create table public.guides (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.machine_templates (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  -- Object name inside the `guides` bucket: "{template_id}/{uuid}.pdf".
  storage_path text unique check (
    storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.pdf$'
    and split_part(storage_path, '/', 1) = template_id::text
  ),
  -- The name the Team Lead uploaded, shown on the card; and its size in bytes («1,1 MB»).
  file_name text check (char_length(file_name) between 1 and 200),
  file_size bigint check (file_size between 1 and 26214400),
  -- Company videos only, shown through youtube-nocookie.com (brief §8).
  youtube_url text check (
    youtube_url ~ '^https://(www\.)?(youtube\.com/watch\?v=|youtu\.be/)[A-Za-z0-9_-]{11}([&?][^\s]*)?$'
  ),
  position integer not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint guides_has_content check (num_nonnulls(storage_path, youtube_url) >= 1),
  constraint guides_file_complete check ((storage_path is null) = (file_name is null)
    and (storage_path is null) = (file_size is null)),
  constraint guides_id_template_key unique (id, template_id)
);
create index guides_template_id_idx on public.guides (template_id);
create index guides_created_by_idx on public.guides (created_by);

create trigger guides_set_updated_at
before update on public.guides
for each row execute function private.set_updated_at();

-- «Ligar aos planos»: the guide shows on the tasks of these plans. Both sides carry the model,
-- so the database refuses a plan from another model.
create table public.guide_plans (
  guide_id uuid not null,
  plan_id uuid not null,
  template_id uuid not null,
  primary key (guide_id, plan_id),
  constraint guide_plans_guide_fkey foreign key (guide_id, template_id)
    references public.guides (id, template_id) on delete cascade,
  constraint guide_plans_plan_fkey foreign key (plan_id, template_id)
    references public.plans (id, template_id) on delete cascade
);
create index guide_plans_plan_id_idx on public.guide_plans (plan_id, template_id);
create index guide_plans_guide_template_idx on public.guide_plans (guide_id, template_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- Privileges and RLS: everyone active reads (brief §3); the Team Lead writes.
-- ─────────────────────────────────────────────────────────────────────────────

revoke all on public.guides, public.guide_plans from anon, authenticated;
grant select, insert, update, delete on public.guides, public.guide_plans to authenticated;
alter table public.guides enable row level security;
alter table public.guide_plans enable row level security;

create policy guides_select_active on public.guides
for select to authenticated using ((select private.is_active_user()));
create policy guides_write_team_lead on public.guides
for all to authenticated
using ((select private.is_team_lead()))
with check ((select private.is_team_lead()));

create policy guide_plans_select_active on public.guide_plans
for select to authenticated using ((select private.is_active_user()));
create policy guide_plans_write_team_lead on public.guide_plans
for all to authenticated
using ((select private.is_team_lead()))
with check ((select private.is_team_lead()));

-- Uploads go under an existing model's folder. `objects.name` is qualified: inside the subquery
-- a bare `name` would be ambiguous.
create policy guides_objects_insert_team_lead on storage.objects
for insert to authenticated
with check (
  bucket_id = 'guides'
  and (select private.is_team_lead())
  and exists (
    select 1 from public.machine_templates t
    where t.id::text = (storage.foldername(objects.name))[1]
  )
);
