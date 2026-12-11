import 'server-only'

import { cache } from 'react'

import { templateFieldsSchema } from '@inotool/validation'

import { createSupabaseServerClient } from '@/lib/supabase/server'

import type { MachineModel, PlanGuide } from './types'

/**
 * Every machine model with its latest field version, plans and active machines (#60), read with
 * the person's own session (everyone active may read; only the Team Lead writes). Stored fields
 * are parsed with the shared schema; a version that no longer parses shows no fields rather than
 * breaking the page. Cached per request: the settings layout and page share one read.
 */
export const getModels = cache(async (): Promise<MachineModel[]> => {
  const supabase = await createSupabaseServerClient()
  const [templates, versions, plans, machines, sectors, areas, openTasks, guides, guideLinks] =
    await Promise.all([
      supabase.from('machine_templates').select('id, sector_id, model_name').order('model_name'),
      supabase
        .from('template_versions')
        .select('template_id, version, fields')
        .order('version', { ascending: false }),
      supabase
        .from('plans')
        .select('id, template_id, name, interval_days, interval_hours, warn_days, warn_hours')
        .eq('is_active', true)
        .order('position')
        .order('name'),
      supabase
        .from('machines')
        .select('id, name, template_id, working_area_id')
        .eq('is_active', true)
        .order('name'),
      supabase.from('sectors').select('id, name'),
      supabase.from('working_areas').select('id, name, short_code, position').order('position'),
      supabase
        .from('tasks')
        .select('plan_id')
        .in('status', ['scheduled', 'due_soon', 'due', 'overdue']),
      supabase
        .from('guides')
        .select('id, title, file_size, storage_path, youtube_url')
        .order('title'),
      supabase.from('guide_plans').select('guide_id, plan_id'),
    ])
  const guideById = new Map((guides.data ?? []).map((row) => [row.id, row]))
  const guidesByPlan = new Map<string, PlanGuide[]>()
  for (const link of guideLinks.data ?? []) {
    const guide = guideById.get(link.guide_id)
    if (!guide) continue
    const entries = [
      ...(guide.storage_path
        ? [{ guideId: guide.id, title: guide.title, kind: 'pdf' as const, size: guide.file_size }]
        : []),
      ...(guide.youtube_url
        ? [{ guideId: guide.id, title: guide.title, kind: 'video' as const, size: null }]
        : []),
    ]
    guidesByPlan.set(link.plan_id, [...(guidesByPlan.get(link.plan_id) ?? []), ...entries])
  }
  const openByPlan = new Map<string, number>()
  for (const row of openTasks.data ?? []) {
    openByPlan.set(row.plan_id, (openByPlan.get(row.plan_id) ?? 0) + 1)
  }

  const sectorName = new Map((sectors.data ?? []).map((row) => [row.id, row.name]))
  const areaById = new Map((areas.data ?? []).map((row) => [row.id, row]))
  const areaOrder = new Map((areas.data ?? []).map((row, index) => [row.id, index]))

  // Versions arrive newest first: the first one seen per template is the latest.
  const latest = new Map<string, { version: number; fields: unknown }>()
  for (const row of versions.data ?? []) {
    if (!latest.has(row.template_id)) latest.set(row.template_id, row)
  }

  return (templates.data ?? []).map((template) => {
    const version = latest.get(template.id)
    const parsed = version ? templateFieldsSchema.safeParse(version.fields) : null
    return {
      id: template.id,
      name: template.model_name,
      sectorId: template.sector_id,
      sectorName: sectorName.get(template.sector_id) ?? '',
      version: version?.version ?? 0,
      fields: parsed?.success ? parsed.data : [],
      plans: (plans.data ?? [])
        .filter((plan) => plan.template_id === template.id)
        .map((plan) => ({
          id: plan.id,
          name: plan.name,
          intervalDays: plan.interval_days,
          intervalHours: plan.interval_hours,
          warnDays: plan.warn_days,
          warnHours: plan.warn_hours,
          openTasks: openByPlan.get(plan.id) ?? 0,
          guides: guidesByPlan.get(plan.id) ?? [],
        })),
      machines: (machines.data ?? [])
        .filter((machine) => machine.template_id === template.id)
        .sort(
          (a, b) =>
            (areaOrder.get(a.working_area_id) ?? 0) - (areaOrder.get(b.working_area_id) ?? 0),
        )
        .map((machine) => {
          const area = areaById.get(machine.working_area_id)
          return {
            id: machine.id,
            name: machine.name,
            areaCode: area?.short_code ?? '',
            areaName: area?.name ?? '',
          }
        }),
    }
  })
})

/** Sectors for the «Adicionar modelo» form. */
export async function getSectorOptions(): Promise<{ id: string; name: string }[]> {
  const supabase = await createSupabaseServerClient()
  const { data } = await supabase.from('sectors').select('id, name').order('position')
  return data ?? []
}
