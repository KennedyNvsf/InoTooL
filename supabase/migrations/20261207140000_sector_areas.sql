-- Sector areas (ticket #59, Figma TL-08 / TL-09).
-- A working area («Fiação 1», short code F1) is shared across the floor, and each sector lists
-- the areas it has, even before any machine is added («Penteadeiras · Fiação 1 · sem máquinas»).
-- This link table holds that list and its order; a machine may only use an area linked to its own
-- sector. Sectors also record who created them («Criado hoje por N. Silva»).
-- Guide: docs/guides/floor-model.md

alter table public.sectors
add column created_by uuid references public.profiles (id) on delete set null;
create index sectors_created_by_idx on public.sectors (created_by);

create table public.sector_areas (
  sector_id uuid not null references public.sectors (id) on delete cascade,
  working_area_id uuid not null references public.working_areas (id) on delete restrict,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (sector_id, working_area_id)
);
create index sector_areas_working_area_id_idx on public.sector_areas (working_area_id);

-- Machines added before this table existed keep their (sector, area) pair.
insert into public.sector_areas (sector_id, working_area_id)
select distinct m.sector_id, m.working_area_id from public.machines m
on conflict do nothing;

alter table public.machines
add constraint machines_area_in_sector_fkey foreign key (sector_id, working_area_id)
  references public.sector_areas (sector_id, working_area_id) on delete restrict;
create index machines_sector_area_idx on public.machines (sector_id, working_area_id);

revoke all on public.sector_areas from anon, authenticated;
grant select, insert, update, delete on public.sector_areas to authenticated;
alter table public.sector_areas enable row level security;

create policy sector_areas_select_active on public.sector_areas
for select to authenticated using ((select private.is_active_user()));
create policy sector_areas_write_team_lead on public.sector_areas
for all to authenticated
using ((select private.is_team_lead()))
with check ((select private.is_team_lead()));
