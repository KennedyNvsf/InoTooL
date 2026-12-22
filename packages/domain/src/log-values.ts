/**
 * The values of a maintenance log, checked against the template version it was filled in
 * (ADR-009, #88). Shared by the log form (as the técnico types) and the sync endpoint (on the
 * server), so both agree. No Zod: the form runs in the browser and stays light.
 *
 * Values are a plain object keyed by field id:
 * - check  → boolean (a required check must be ticked: «Verificação *»)
 * - number → number, within min/max and the allowed decimals
 * - text   → string, at most 2000 characters
 * - choice → one of the field's options
 * - date   → calendar date `YYYY-MM-DD`
 * An empty optional field is left out. Unknown keys are dropped.
 */

/** What the check needs of a template field (TemplateField from @inotool/validation fits). */
export type LogField =
  | { id: string; type: 'check'; required: boolean }
  | { id: string; type: 'text'; required: boolean }
  | { id: string; type: 'date'; required: boolean }
  | { id: string; type: 'choice'; required: boolean; options: readonly string[] }
  | {
      id: string
      type: 'number'
      required: boolean
      decimals?: number
      min?: number
      max?: number
      updatesHours?: boolean
    }

export type LogValue = boolean | number | string

export type LogValueError =
  | 'required'
  | 'notTicked'
  | 'notANumber'
  | 'tooManyDecimals'
  | 'belowMin'
  | 'aboveMax'
  | 'tooLong'
  | 'notAnOption'
  | 'notADate'

export type LogValuesCheck =
  | { ok: true; values: Record<string, LogValue> }
  | { ok: false; errors: Record<string, LogValueError> }

export const LOG_TEXT_MAX = 2000

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function isCalendarDate(text: string): boolean {
  if (!DATE_PATTERN.test(text)) return false
  const date = new Date(`${text}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text
}

function decimalsOf(value: number): number {
  const text = String(value)
  const dot = text.indexOf('.')
  return dot < 0 ? 0 : text.length - dot - 1
}

function isEmpty(value: unknown): boolean {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '')
}

function checkOne(field: LogField, raw: unknown): { value?: LogValue; error?: LogValueError } {
  if (field.type === 'check') {
    const ticked = raw === true
    if (field.required && !ticked) return { error: 'notTicked' }
    return { value: ticked }
  }
  if (isEmpty(raw)) return field.required ? { error: 'required' } : {}

  switch (field.type) {
    case 'number': {
      const value = typeof raw === 'number' ? raw : Number(String(raw).trim().replace(',', '.'))
      if (!Number.isFinite(value)) return { error: 'notANumber' }
      if (decimalsOf(value) > (field.decimals ?? 3)) return { error: 'tooManyDecimals' }
      if (field.min !== undefined && value < field.min) return { error: 'belowMin' }
      if (field.max !== undefined && value > field.max) return { error: 'aboveMax' }
      return { value }
    }
    case 'text': {
      const value = String(raw).trim()
      return value.length > LOG_TEXT_MAX ? { error: 'tooLong' } : { value }
    }
    case 'choice': {
      const value = String(raw)
      return field.options.includes(value) ? { value } : { error: 'notAnOption' }
    }
    case 'date': {
      const value = String(raw)
      return isCalendarDate(value) ? { value } : { error: 'notADate' }
    }
  }
}

/** Checks every field; on success returns the clean values (unknown keys dropped). */
export function checkLogValues(
  fields: readonly LogField[],
  raw: Readonly<Record<string, unknown>>,
): LogValuesCheck {
  const values: Record<string, LogValue> = {}
  const errors: Record<string, LogValueError> = {}
  for (const field of fields) {
    const result = checkOne(field, raw[field.id])
    if (result.error) errors[field.id] = result.error
    else if (result.value !== undefined) values[field.id] = result.value
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, values }
}

/**
 * The counter reading a log carries: the value of the field marked «atualiza as horas»
 * (ADR-010), if the template has one and it was filled in.
 */
export function hoursFromLogValues(
  fields: readonly LogField[],
  values: Readonly<Record<string, LogValue>>,
): number | null {
  const field = fields.find((candidate) => candidate.type === 'number' && candidate.updatesHours)
  const value = field ? values[field.id] : undefined
  return typeof value === 'number' ? value : null
}
