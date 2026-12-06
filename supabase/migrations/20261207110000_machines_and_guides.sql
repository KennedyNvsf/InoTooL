-- Machines and guides (ticket #56, brief §3, §6, §9, ADR-010).
-- A machine is one instance of a template, in a sector and a working area. Names repeat across
-- areas ("Lam1" in F1 and in F2), so the name is unique per area and every list shows the area
-- prefix. `external_key` is a stable machine ID for future MQTT topics: it never changes when
-- the machine is renamed. Guides attach a PDF (private Storage bucket) and/or a company YouTube
-- link to a machine. Everyone active reads; only the Team Lead writes.
-- Guide: docs/guides/floor-model.md

-- Lets machines reference (template, sector) so a machine can only use a template of its own
-- sector, enforced by the foreign key below.
alter table public.machine_templates
add constraint machine_templates_id_sector_key unique (id, sector_id);

create table public.machines (
  id uuid primary key default gen_random_uuid(),
  -- Lowercase, URL- and topic-safe; generated when not given.
  external_key text not null unique
    default ('m-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))
    check (external_key ~ '^[a-z0-9][a-z0-9_-]{2,63}$'),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  sector_id uuid not null references public.sectors (id) on delete restrict,
  working_area_id uuid not null references public.working_areas (id) on delete restrict,
  template_id uuid not null,
  is_active boolean not null default true,
  position integer not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint machines_area_name_key unique (working_area_id, name),
  constraint machines_template_in_sector_fkey foreign key (template_id, sector_id)
    references public.machine_templates (id, sector_id) on delete restrict
);
create index machines_sector_id_idx on public.machines (sector_id);
create index machines_template_sector_idx on public.machines (template_id, sector_id);
create index machines_created_by_idx on public.machines (created_by);

create trigger machines_set_updated_at
before update on public.machines
for each row execute function private.set_updated_at();

create table public.guides (
  id uuid primary key default gen_random_uuid(),
  machine_id uuid not null references public.machines (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  -- Object name inside the `guides` bucket: "{machine_id}/{uuid}.pdf".
  storage_path text check (
    storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.pdf$'
    and split_part(storage_path, '/', 1) = machine_id::text
  ),
  -- Company videos only, shown through youtube-nocookie.com (brief §8).
  youtube_url text check (
    youtube_url ~ '^https://(www\.)?(youtube\.com/watch\?v=|youtu\.be/)[A-Za-z0-9_-]{11}([&?][^\s]*)?$'
  ),
  position integer not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint guides_has_content check (num_nonnulls(storage_path, youtube_url) >= 1)
);
create index guides_machine_id_idx on public.guides (machine_id);
create index guides_created_by_idx on public.guides (created_by);

create trigger guides_set_updated_at
before update on public.guides
for each row execute function private.set_updated_at();

-- ─────────────────────────────────────────────────────────────────────────────
-- Privileges and RLS: everyone active reads (brief §3); the Team Lead writes.
-- ─────────────────────────────────────────────────────────────────────────────

revoke all on public.machines, public.guides from anon, authenticated;
grant select, insert, update, delete on public.machines, public.guides to authenticated;

alter table public.machines enable row level security;
alter table public.guides enable row level security;

create policy machines_select_active on public.machines
for select to authenticated using ((select private.is_active_user()));
create policy machines_write_team_lead on public.machines
for all to authenticated
using ((select private.is_team_lead()))
with check ((select private.is_team_lead()));

create policy guides_select_active on public.guides
for select to authenticated using ((select private.is_active_user()));
create policy guides_write_team_lead on public.guides
for all to authenticated
using ((select private.is_team_lead()))
with check ((select private.is_team_lead()));

-- ─────────────────────────────────────────────────────────────────────────────
-- Storage: private bucket for guide PDFs, 25 MB, PDF only (brief §6). Files are served by
-- short-lived signed URLs created on the server; nothing is public.
-- ─────────────────────────────────────────────────────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('guides', 'guides', false, 26214400, array['application/pdf'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy guides_objects_select_active on storage.objects
for select to authenticated
using (bucket_id = 'guides' and (select private.is_active_user()));

-- Uploads go under an existing machine's folder. `objects.name` is qualified: inside the
-- subquery a bare `name` would be the machine's name.
create policy guides_objects_insert_team_lead on storage.objects
for insert to authenticated
with check (
  bucket_id = 'guides'
  and (select private.is_team_lead())
  and exists (
    select 1 from public.machines m where m.id::text = (storage.foldername(objects.name))[1]
  )
);

create policy guides_objects_update_team_lead on storage.objects
for update to authenticated
using (bucket_id = 'guides' and (select private.is_team_lead()))
with check (bucket_id = 'guides' and (select private.is_team_lead()));

create policy guides_objects_delete_team_lead on storage.objects
for delete to authenticated
using (bucket_id = 'guides' and (select private.is_team_lead()));
