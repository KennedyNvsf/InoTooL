import type { useTranslations } from 'next-intl'

import type { LogValueError } from '@inotool/domain'
import type { TemplateField } from '@inotool/validation'

/** Shared by the log form (TC-05) and the correction form (TC-14). */

type Translate = ReturnType<typeof useTranslations<'logForm'>>

export const VALUE_ERROR: Record<LogValueError, Parameters<Translate>[0]> = {
  required: 'errorRequired',
  notTicked: 'errorNotTicked',
  notANumber: 'errorNumber',
  tooManyDecimals: 'errorDecimals',
  belowMin: 'errorMin',
  aboveMax: 'errorMax',
  tooLong: 'errorTooLong',
  notAnOption: 'errorRequired',
  notADate: 'errorDate',
}

export function isValueError(code: string): code is LogValueError {
  return Object.hasOwn(VALUE_ERROR, code)
}

/** What was typed for a field, as text (values hold strings until checked). */
export function textOf(value: unknown): string {
  return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : ''
}

/** «Lubrificante aplicado (ml) *». */
export function fieldLabel(field: TemplateField): string {
  const unit = field.type === 'number' && field.unit ? ` (${field.unit})` : ''
  return `${field.label}${unit}${field.required ? ' *' : ''}`
}
