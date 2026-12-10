import { z } from 'zod'

import { FIELD_TYPES, type FieldType } from './field-types'

/**
 * The log fields of a machine template (ticket #55, ADR-009). The Team Lead builds them; each
 * saved change publishes a new template version, and a log keeps the version it was written
 * with. Shared by the template editor, the server action that publishes a version and the log
 * form (M4), so all three agree on what a field is.
 */

export { FIELD_TYPES, type FieldType }

const base = {
  /** Stable key: the same field keeps its id across versions, so history can line up. */
  id: z
    .string()
    .trim()
    .regex(/^[a-z0-9][a-z0-9-]{0,39}$/),
  label: z.string().trim().min(1).max(80),
  required: z.boolean(),
  /** Short help shown under the field in the log form. */
  help: z.string().trim().max(160).optional(),
}

const checkField = z.object({ ...base, type: z.literal('check') })
const textField = z.object({ ...base, type: z.literal('text') })
const dateField = z.object({ ...base, type: z.literal('date') })
/** One answer from a short list the Team Lead writes («Escolha»). */
const choiceField = z
  .object({
    ...base,
    type: z.literal('choice'),
    options: z.array(z.string().trim().min(1).max(60)).min(2).max(20),
  })
  .refine((field) => new Set(field.options).size === field.options.length, {
    error: 'options must be unique',
    path: ['options'],
  })
const numberField = z
  .object({
    ...base,
    type: z.literal('number'),
    unit: z.string().trim().max(16).optional(),
    /** «Casas decimais»: how many decimals the técnico may enter. */
    decimals: z.number().int().min(0).max(3).optional(),
    min: z.number().optional(),
    max: z.number().optional(),
    /** The value is the machine's operating hours: saving the log records a reading (ADR-010). */
    updatesHours: z.boolean().optional(),
  })
  .refine((field) => field.min === undefined || field.max === undefined || field.min <= field.max, {
    error: 'min must not be above max',
    path: ['max'],
  })

export const templateFieldSchema = z.discriminatedUnion('type', [
  checkField,
  numberField,
  textField,
  choiceField,
  dateField,
])
export type TemplateField = z.infer<typeof templateFieldSchema>

export const templateFieldsSchema = z
  .array(templateFieldSchema)
  .min(1)
  .max(60)
  .superRefine((fields, context) => {
    const ids = new Set<string>()
    fields.forEach((field, index) => {
      if (ids.has(field.id)) {
        context.addIssue({
          code: 'custom',
          message: 'field ids must be unique',
          path: [index, 'id'],
        })
      }
      ids.add(field.id)
    })
    const hourFields = fields.filter((field) => field.type === 'number' && field.updatesHours)
    if (hourFields.length > 1) {
      context.addIssue({
        code: 'custom',
        message: 'only one field can update the machine hours',
        path: [],
      })
    }
  })
export type TemplateFields = z.infer<typeof templateFieldsSchema>
