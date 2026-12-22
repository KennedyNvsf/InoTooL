import { describe, expect, it } from 'vitest'

import { checkLogValues, hoursFromLogValues, type LogField } from './log-values'

const FIELDS: LogField[] = [
  { id: 'fusos', type: 'check', required: true },
  { id: 'oleo', type: 'check', required: false },
  { id: 'contador', type: 'number', required: true, decimals: 0, min: 0, updatesHours: true },
  { id: 'lubrificante', type: 'number', required: false, decimals: 1, max: 500 },
  { id: 'estado', type: 'choice', required: true, options: ['Bom', 'Gasto'] },
  { id: 'data-peca', type: 'date', required: false },
  { id: 'notas', type: 'text', required: false },
]

const GOOD = { fusos: true, contador: 39912, estado: 'Bom' }

describe('checkLogValues', () => {
  it('accepts a complete log and drops unknown keys and empty optionals', () => {
    expect(checkLogValues(FIELDS, { ...GOOD, notas: '  ', extra: 'x' })).toEqual({
      ok: true,
      values: { fusos: true, oleo: false, contador: 39912, estado: 'Bom' },
    })
  })

  it('reads numbers typed with a comma', () => {
    expect(checkLogValues(FIELDS, { ...GOOD, lubrificante: '12,5' })).toMatchObject({
      ok: true,
      values: { lubrificante: 12.5 },
    })
  })

  it('reports every field in error', () => {
    expect(
      checkLogValues(FIELDS, { contador: 'abc', estado: 'Novo', 'data-peca': '2026-02-30' }),
    ).toEqual({
      ok: false,
      errors: {
        fusos: 'notTicked',
        contador: 'notANumber',
        estado: 'notAnOption',
        'data-peca': 'notADate',
      },
    })
  })

  it('checks required values, decimals and limits', () => {
    expect(checkLogValues(FIELDS, { fusos: true, estado: 'Bom' })).toMatchObject({
      errors: { contador: 'required' },
    })
    expect(checkLogValues(FIELDS, { ...GOOD, contador: 1.5 })).toMatchObject({
      errors: { contador: 'tooManyDecimals' },
    })
    expect(checkLogValues(FIELDS, { ...GOOD, contador: -1 })).toMatchObject({
      errors: { contador: 'belowMin' },
    })
    expect(checkLogValues(FIELDS, { ...GOOD, lubrificante: 501 })).toMatchObject({
      errors: { lubrificante: 'aboveMax' },
    })
    expect(checkLogValues(FIELDS, { ...GOOD, notas: 'x'.repeat(2001) })).toMatchObject({
      errors: { notas: 'tooLong' },
    })
  })
})

describe('hoursFromLogValues', () => {
  it('reads the field that updates the machine hours', () => {
    expect(hoursFromLogValues(FIELDS, { contador: 39912 })).toBe(39912)
    expect(hoursFromLogValues(FIELDS, {})).toBeNull()
    expect(hoursFromLogValues(FIELDS.slice(0, 1), { fusos: true })).toBeNull()
  })
})
