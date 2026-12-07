import 'server-only'

import type { HealthState } from '@inotool/domain'

import { createSupabaseServerClient } from '@/lib/supabase/server'

import type { FloorSector, WorkingArea } from './types'

function isHealth(value: string | undefined): value is HealthState {
  return value === 'ok' || value === 'due_soon' || value === 'overdue' || value === 'no_plan'
}

function toHealth(value: string | undefined): HealthState {
  return isHealth(value) ? value : 'no_plan'
}

/**
 * The floor for the Setores screens (#59), read with the person's own session: RLS lets every
 * active person read sectors, areas, machines and health (brief §3). One round trip per table,
 * in parallel; the shapes are joined here.
 */
export async function getFloor(): Promise<{ sectors: FloorSector[]; areas: WorkingArea[] }> {
  const supabase = await createSupabaseServerClient()
  const [sectorsResult, linksResult, areasResult, machinesResult, templatesResult, healthResult] =
    await Promise.all([
      supabase
        .from('sectors')
        .select('id, name, position, created_at, created_by')
        .order('position'),
      supabase
        .from('sector_areas')
        .select('sector_id, working_area_id, position')
        .order('position'),
      supabase.from('working_areas').select('id, name, short_code, position').order('position'),
      supabase
        .from('machines')
        .select('id, name, sector_id, working_area_id, position')
        .eq('is_active', true)
        .order('position')
        .order('name'),
      supabase.from('machine_templates').select('sector_id, model_name').order('model_name'),
      supabase.rpc('machine_health'),
    ])

  const sectors = sectorsResult.data ?? []
  const creatorIds = [
    ...new Set(sectors.flatMap((row) => (row.created_by ? [row.created_by] : []))),
  ]
  const { data: creators } =
    creatorIds.length > 0
      ? await supabase.from('profiles').select('id, full_name').in('id', creatorIds)
      : { data: [] }
  const creatorName = new Map((creators ?? []).map((row) => [row.id, row.full_name]))

  const areas = (areasResult.data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    shortCode: row.short_code,
  }))
  const areaById = new Map(areas.map((area) => [area.id, area]))
  const health = new Map((healthResult.data ?? []).map((row) => [row.machine_id, row.health]))
  const machines = machinesResult.data ?? []
  const links = linksResult.data ?? []
  const templates = templatesResult.data ?? []

  return {
    areas,
    sectors: sectors.map((sector) => ({
      id: sector.id,
      name: sector.name,
      createdAt: sector.created_at,
      createdBy: sector.created_by ? (creatorName.get(sector.created_by) ?? null) : null,
      models: templates.filter((row) => row.sector_id === sector.id).map((row) => row.model_name),
      areas: links
        .filter((link) => link.sector_id === sector.id)
        .flatMap((link) => {
          const area = areaById.get(link.working_area_id)
          if (!area) return []
          return [
            {
              ...area,
              machines: machines
                .filter(
                  (machine) =>
                    machine.sector_id === sector.id && machine.working_area_id === area.id,
                )
                .map((machine) => ({
                  id: machine.id,
                  name: machine.name,
                  health: toHealth(health.get(machine.id)),
                })),
            },
          ]
        }),
    })),
  }
}
