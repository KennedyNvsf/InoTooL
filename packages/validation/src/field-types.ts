/**
 * Figma TL-05 (88:1634): Verificação (sim/não), Número, Texto, Escolha, Data. Date, duration,
 * técnico and machine are fixed fields on every log («Campos fixos»), not template fields.
 *
 * Kept free of Zod and exported on its own (`@inotool/validation/field-types`), so client code
 * that only needs the list (the field editor) doesn't load Zod, whose start-up probe for `eval`
 * would trip the Content Security Policy.
 */
export const FIELD_TYPES = ['check', 'number', 'text', 'choice', 'date'] as const
export type FieldType = (typeof FIELD_TYPES)[number]
