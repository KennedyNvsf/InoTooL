import type { TemplateField } from '@inotool/validation'

/**
 * Machine models (templates) as Definições › Modelos de máquina shows them (TL-05 / TL-11, #60):
 * the latest published field version, the plans and the machines on the model.
 */

export type ModelPlan = {
  id: string
  name: string
  intervalDays: number | null
  intervalHours: number | null
  warnDays: number | null
  warnHours: number | null
  /** Open tasks of this plan the reader may see (all, for the Team Lead): TL-12's count. */
  openTasks: number
  /** «Guias do plano»: one entry per linked PDF and per linked video (#63). */
  guides: PlanGuide[]
}

export type PlanGuide = {
  guideId: string
  title: string
  kind: 'pdf' | 'video'
  /** Bytes, for a PDF. */
  size: number | null
}

export type ModelMachine = { id: string; name: string; areaCode: string; areaName: string }

export type MachineModel = {
  id: string
  name: string
  sectorId: string
  sectorName: string
  /** Latest published version, or 0 before the first field is saved. */
  version: number
  fields: TemplateField[]
  plans: ModelPlan[]
  machines: ModelMachine[]
}

/** Lowercase, accent-free, hyphenated id from a label, unique among `taken` («Leitura do contador» → leitura-do-contador). */
export function fieldIdFrom(label: string, taken: ReadonlySet<string>): string {
  const base =
    label
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 36)
      .replace(/-+$/g, '') || 'campo'
  if (!taken.has(base)) return base
  for (let n = 2; ; n += 1) {
    const candidate = `${base}-${String(n)}`
    if (!taken.has(candidate)) return candidate
  }
}

/** Puts a field in place of the one with its id, or adds it at the end. */
export function upsertField(
  fields: readonly TemplateField[],
  field: TemplateField,
): TemplateField[] {
  const index = fields.findIndex((candidate) => candidate.id === field.id)
  if (index < 0) return [...fields, field]
  return fields.map((candidate, i) => (i === index ? field : candidate))
}

export function removeField(fields: readonly TemplateField[], id: string): TemplateField[] {
  return fields.filter((field) => field.id !== id)
}

/** Moves a field one place up or down; unchanged at either end. */
export function moveField(
  fields: readonly TemplateField[],
  id: string,
  direction: 'up' | 'down',
): TemplateField[] {
  const index = fields.findIndex((field) => field.id === id)
  const target = direction === 'up' ? index - 1 : index + 1
  if (index < 0 || target < 0 || target >= fields.length) return [...fields]
  const next = [...fields]
  const [field] = next.splice(index, 1)
  if (field) next.splice(target, 0, field)
  return next
}

/** Reorders by id list; ids not in the list keep their relative order at the end. */
export function orderFields(
  fields: readonly TemplateField[],
  ids: readonly string[],
): TemplateField[] {
  const byId = new Map(fields.map((field) => [field.id, field]))
  const ordered = ids.flatMap((id) => {
    const field = byId.get(id)
    return field ? [field] : []
  })
  const rest = fields.filter((field) => !ids.includes(field.id))
  return [...ordered, ...rest]
}

/** The `field` URL parameter: an existing field id, or «new». */
export function readFieldParam(value: string | null, fields: readonly TemplateField[]) {
  if (value === 'new') return 'new' as const
  return fields.find((field) => field.id === value) ?? null
}

/** The tab on Modelos de máquina lives in the URL (`?tab=`), so the header's action follows it. */
export type ModelTab = 'fields' | 'plans' | 'machines'

/** `?plan=` opens the Planos tab and `?field=` the fields, whatever `?tab=` says. */
export function readModelTab(params: {
  tab: string | null
  plan: string | null
  field: string | null
}): ModelTab {
  if (params.plan) return 'plans'
  if (params.field) return 'fields'
  return params.tab === 'plans' || params.tab === 'machines' ? params.tab : 'fields'
}
