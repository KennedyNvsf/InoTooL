import { describe, expect, it } from 'vitest'

import { templateFieldsSchema } from './template-fields'

const belts = { id: 'correias', type: 'check', label: 'Correias verificadas', required: true }
const hours = {
  id: 'horas',
  type: 'number',
  label: 'Horas da máquina',
  required: true,
  unit: 'h',
  min: 0,
  updatesHours: true,
}

describe('templateFieldsSchema', () => {
  it('accepts every field type', () => {
    const result = templateFieldsSchema.safeParse([
      belts,
      hours,
      { id: 'obs', type: 'text', label: 'Observações', required: false },
      { id: 'data', type: 'date', label: 'Data', required: true },
      { id: 'estado', type: 'choice', label: 'Estado', required: true, options: ['Bom', 'Gasto'] },
    ])
    expect(result.success).toBe(true)
  })

  it('needs at least one field', () => {
    expect(templateFieldsSchema.safeParse([]).success).toBe(false)
  })

  it('refuses repeated field ids', () => {
    expect(templateFieldsSchema.safeParse([belts, { ...belts, label: 'Outra' }]).success).toBe(
      false,
    )
  })

  it('allows only one field to update the machine hours', () => {
    expect(templateFieldsSchema.safeParse([hours, { ...hours, id: 'horas-2' }]).success).toBe(false)
  })

  it('needs two or more distinct options for a choice, and up to 3 decimals', () => {
    const choice = { id: 'estado', type: 'choice', label: 'Estado', required: true }
    expect(templateFieldsSchema.safeParse([{ ...choice, options: ['Bom'] }]).success).toBe(false)
    expect(templateFieldsSchema.safeParse([{ ...choice, options: ['Bom', 'Bom'] }]).success).toBe(
      false,
    )
    expect(templateFieldsSchema.safeParse([{ ...hours, decimals: 4 }]).success).toBe(false)
    expect(templateFieldsSchema.safeParse([{ ...hours, decimals: 1 }]).success).toBe(true)
  })

  it('refuses unknown types, bad ids and a min above max', () => {
    expect(templateFieldsSchema.safeParse([{ ...belts, type: 'photo' }]).success).toBe(false)
    expect(templateFieldsSchema.safeParse([{ ...belts, type: 'duration' }]).success).toBe(false)
    expect(templateFieldsSchema.safeParse([{ ...belts, id: 'Not Valid' }]).success).toBe(false)
    expect(templateFieldsSchema.safeParse([{ ...hours, min: 10, max: 5 }]).success).toBe(false)
  })

  it('trims labels and refuses empty ones', () => {
    const parsed = templateFieldsSchema.parse([{ ...belts, label: '  Correias  ' }])
    expect(parsed[0]?.label).toBe('Correias')
    expect(templateFieldsSchema.safeParse([{ ...belts, label: '   ' }]).success).toBe(false)
  })
})
