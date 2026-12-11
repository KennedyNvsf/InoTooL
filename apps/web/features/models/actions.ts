'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { templateFieldSchema, templateFieldsSchema, type TemplateField } from '@inotool/validation'

import { getCurrentPerson } from '@/lib/auth/current-person'
import { createSupabaseServerClient } from '@/lib/supabase/server'

import { PLAN_MODES, readPlanDraft } from './plan-form'
import { fieldIdFrom, orderFields, removeField, upsertField } from './types'

/**
 * Machine models TL-05 / TL-11 (#60). Every write uses the Team Lead's own session: templates and
 * plans have Team Lead-only write policies, and field versions are only published through
 * `publish_template_version`, which checks an active Team Lead and numbers the version in one
 * transaction. Each field change publishes a new version; saved logs keep theirs (ADR-009).
 */

export type ModelResult =
  | { ok: true; id: string }
  | { ok: false; error: 'duplicate' | 'invalid' | 'stale' | 'lastField' | 'generic' }

const id = z.uuid()

async function requireTeamLead() {
  const me = await getCurrentPerson()
  return me?.role === 'team_lead' ? me : null
}

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>

async function latestFields(
  supabase: Supabase,
  templateId: string,
): Promise<{ version: number; fields: TemplateField[] } | null> {
  const { data, error } = await supabase
    .from('template_versions')
    .select('version, fields')
    .eq('template_id', templateId)
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) return null
  if (!data) return { version: 0, fields: [] }
  const parsed = templateFieldsSchema.safeParse(data.fields)
  return parsed.success ? { version: data.version, fields: parsed.data } : null
}

/**
 * Publishes `next` as the template's new version if nobody published since `expectedVersion`
 * (two Team Leads editing at once get «stale» instead of silently overwriting each other).
 */
async function publish(
  templateId: string,
  expectedVersion: number,
  change: (fields: TemplateField[]) => TemplateField[] | 'lastField',
): Promise<ModelResult> {
  const supabase = await createSupabaseServerClient()
  const current = await latestFields(supabase, templateId)
  if (!current) return { ok: false, error: 'generic' }
  if (current.version !== expectedVersion) return { ok: false, error: 'stale' }
  const next = change(current.fields)
  if (next === 'lastField') return { ok: false, error: 'lastField' }
  const parsed = templateFieldsSchema.safeParse(next)
  if (!parsed.success) return { ok: false, error: 'invalid' }

  const { error } = await supabase.rpc('publish_template_version', {
    p_template_id: templateId,
    p_fields: parsed.data,
  })
  if (error) return { ok: false, error: 'generic' }
  revalidatePath('/settings/models')
  return { ok: true, id: templateId }
}

const fieldInput = z.object({
  /** Omitted for a new field: the id comes from the label. */
  id: z.string().optional(),
  type: z.enum(['check', 'number', 'text', 'choice', 'date']),
  label: z.string(),
  required: z.boolean(),
  help: z.string().optional(),
  unit: z.string().optional(),
  decimals: z.number().optional(),
  updatesHours: z.boolean().optional(),
  options: z.array(z.string()).optional(),
})

/** Builds the stored field: only the keys its type allows, empty optionals left out. */
function toField(input: z.infer<typeof fieldInput>, fieldId: string): unknown {
  const help = input.help?.trim() ? { help: input.help.trim() } : {}
  const base = { id: fieldId, label: input.label, required: input.required, ...help }
  if (input.type === 'number') {
    return {
      ...base,
      type: 'number',
      ...(input.unit?.trim() ? { unit: input.unit.trim() } : {}),
      ...(input.decimals !== undefined ? { decimals: input.decimals } : {}),
      ...(input.updatesHours ? { updatesHours: true } : {}),
    }
  }
  if (input.type === 'choice') {
    return {
      ...base,
      type: 'choice',
      options: (input.options ?? []).map((option) => option.trim()),
    }
  }
  return { ...base, type: input.type }
}

/** «Guardar campo»: adds a field or changes one. Returns the field's id. */
export async function saveFieldAction(
  templateId: string,
  expectedVersion: number,
  input: unknown,
): Promise<ModelResult> {
  if (!(await requireTeamLead()) || !id.safeParse(templateId).success) {
    return { ok: false, error: 'generic' }
  }
  const parsedInput = fieldInput.safeParse(input)
  if (!parsedInput.success) return { ok: false, error: 'invalid' }

  let savedId = ''
  const result = await publish(templateId, expectedVersion, (fields) => {
    const existing = parsedInput.data.id
      ? fields.find((field) => field.id === parsedInput.data.id)
      : undefined
    const fieldId =
      existing?.id ?? fieldIdFrom(parsedInput.data.label, new Set(fields.map((field) => field.id)))
    const field = templateFieldSchema.safeParse(toField(parsedInput.data, fieldId))
    if (!field.success) return [] // fails the list check below as invalid
    savedId = field.data.id
    // Only one field updates the hours: turning it on here turns it off elsewhere.
    const others =
      field.data.type === 'number' && field.data.updatesHours
        ? fields.map((candidate) =>
            candidate.type === 'number' && candidate.id !== fieldId && candidate.updatesHours
              ? { ...candidate, updatesHours: false }
              : candidate,
          )
        : fields
    return upsertField(others, field.data)
  })
  return result.ok ? { ok: true, id: savedId } : result
}

/** TL-11 «Remover campo»: saved logs keep it; a model needs at least one field. */
export async function removeFieldAction(
  templateId: string,
  expectedVersion: number,
  fieldId: string,
): Promise<ModelResult> {
  if (!(await requireTeamLead()) || !id.safeParse(templateId).success) {
    return { ok: false, error: 'generic' }
  }
  return publish(templateId, expectedVersion, (fields) => {
    const next = removeField(fields, fieldId)
    return next.length === 0 ? 'lastField' : next
  })
}

/** Drag or Alt + ↑/↓: the new order of field ids. */
export async function reorderFieldsAction(
  templateId: string,
  expectedVersion: number,
  ids: unknown,
): Promise<ModelResult> {
  const parsed = z.array(z.string()).max(60).safeParse(ids)
  if (!(await requireTeamLead()) || !id.safeParse(templateId).success || !parsed.success) {
    return { ok: false, error: 'generic' }
  }
  return publish(templateId, expectedVersion, (fields) => orderFields(fields, parsed.data))
}

const modelName = z.string().trim().min(1).max(80)

/** «Adicionar modelo»: a model in a sector, with no fields until the first is saved. */
export async function createModelAction(input: unknown): Promise<ModelResult> {
  const me = await requireTeamLead()
  if (!me) return { ok: false, error: 'generic' }
  const parsed = z.object({ sectorId: id, name: modelName }).safeParse(input)
  if (!parsed.success) return { ok: false, error: 'invalid' }

  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase
    .from('machine_templates')
    .insert({ sector_id: parsed.data.sectorId, model_name: parsed.data.name, created_by: me.id })
    .select('id')
    .single()
  if (error) return { ok: false, error: error.code === '23505' ? 'duplicate' : 'generic' }
  revalidatePath('/settings/models')
  return { ok: true, id: data.id }
}

/** «Duplicar»: same sector, fields and plans, named «… (cópia)»; no machines. */
export async function duplicateModelAction(
  templateId: string,
  copyName: string,
): Promise<ModelResult> {
  const me = await requireTeamLead()
  if (!me || !id.safeParse(templateId).success) return { ok: false, error: 'generic' }
  const name = modelName.safeParse(copyName)
  if (!name.success) return { ok: false, error: 'invalid' }

  const supabase = await createSupabaseServerClient()
  const [{ data: source }, current, { data: plans }] = await Promise.all([
    supabase.from('machine_templates').select('sector_id').eq('id', templateId).single(),
    latestFields(supabase, templateId),
    supabase
      .from('plans')
      .select('name, interval_days, interval_hours, warn_days, warn_hours, position')
      .eq('template_id', templateId)
      .eq('is_active', true),
  ])
  if (!source || !current) return { ok: false, error: 'generic' }

  const { data: copy, error } = await supabase
    .from('machine_templates')
    .insert({ sector_id: source.sector_id, model_name: name.data, created_by: me.id })
    .select('id')
    .single()
  if (error) return { ok: false, error: error.code === '23505' ? 'duplicate' : 'generic' }

  if (current.fields.length > 0) {
    const { error: versionError } = await supabase.rpc('publish_template_version', {
      p_template_id: copy.id,
      p_fields: current.fields,
    })
    if (versionError) return { ok: false, error: 'generic' }
  }
  if (plans && plans.length > 0) {
    const { error: plansError } = await supabase
      .from('plans')
      .insert(plans.map((plan) => ({ ...plan, template_id: copy.id })))
    if (plansError) return { ok: false, error: 'generic' }
  }
  revalidatePath('/settings/models')
  return { ok: true, id: copy.id }
}

export type PlanResult =
  | { ok: true; id: string; machines: number }
  | { ok: false; error: 'invalid' | 'notFound' | 'generic' }

const planInput = z.object({
  /** Omitted for a new plan. */
  id: z.uuid().optional(),
  name: z.string(),
  mode: z.enum(PLAN_MODES),
  intervalDays: z.string(),
  intervalHours: z.string(),
  warnDays: z.string(),
  warnHours: z.string(),
})

async function activeMachines(supabase: Supabase, templateId: string): Promise<number> {
  const { count } = await supabase
    .from('machines')
    .select('id', { count: 'exact', head: true })
    .eq('template_id', templateId)
    .eq('is_active', true)
  return count ?? 0
}

/**
 * «Guardar plano» (TL-06, #61). A new plan goes last; the `plans_sync_tasks` trigger opens a task
 * on every active machine of the model. A changed interval or warning recomputes each open task
 * from that machine's last maintenance. Returns how many machines that touched, for the message.
 */
export async function savePlanAction(templateId: string, raw: unknown): Promise<PlanResult> {
  if (!(await requireTeamLead()) || !id.safeParse(templateId).success) {
    return { ok: false, error: 'generic' }
  }
  const parsed = planInput.safeParse(raw)
  if (!parsed.success) return { ok: false, error: 'invalid' }
  const plan = readPlanDraft(parsed.data)
  if (!plan.ok) return { ok: false, error: 'invalid' }
  const row = {
    name: plan.value.name,
    interval_days: plan.value.intervalDays,
    interval_hours: plan.value.intervalHours,
    warn_days: plan.value.warnDays,
    warn_hours: plan.value.warnHours,
  }

  const supabase = await createSupabaseServerClient()
  let planId = parsed.data.id
  if (planId) {
    const { data, error } = await supabase
      .from('plans')
      .update(row)
      .eq('id', planId)
      .eq('template_id', templateId)
      .eq('is_active', true)
      .select('id')
      .maybeSingle()
    if (error) return { ok: false, error: error.code === '23514' ? 'invalid' : 'generic' }
    if (!data) return { ok: false, error: 'notFound' }
  } else {
    const { data: last } = await supabase
      .from('plans')
      .select('position')
      .eq('template_id', templateId)
      .order('position', { ascending: false })
      .limit(1)
      .maybeSingle()
    const { data, error } = await supabase
      .from('plans')
      .insert({ ...row, template_id: templateId, position: (last?.position ?? 0) + 1 })
      .select('id')
      .single()
    if (error) return { ok: false, error: error.code === '23514' ? 'invalid' : 'generic' }
    planId = data.id
  }
  revalidatePath('/settings/models')
  revalidatePath('/sectors')
  return { ok: true, id: planId, machines: await activeMachines(supabase, templateId) }
}

/**
 * TL-12 «Remover plano». Tasks keep a reference to their plan (history), so the plan is
 * deactivated, not deleted: the trigger cancels its open tasks; saved logs stay.
 */
export async function removePlanAction(templateId: string, planId: string): Promise<PlanResult> {
  if (
    !(await requireTeamLead()) ||
    !id.safeParse(templateId).success ||
    !id.safeParse(planId).success
  ) {
    return { ok: false, error: 'generic' }
  }
  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase
    .from('plans')
    .update({ is_active: false })
    .eq('id', planId)
    .eq('template_id', templateId)
    .eq('is_active', true)
    .select('id')
    .maybeSingle()
  if (error) return { ok: false, error: 'generic' }
  if (!data) return { ok: false, error: 'notFound' }
  revalidatePath('/settings/models')
  revalidatePath('/sectors')
  return { ok: true, id: planId, machines: await activeMachines(supabase, templateId) }
}
