import { describe, expect, it } from 'vitest'

import type { TemplateField } from '@inotool/validation'

import {
  fieldIdFrom,
  moveField,
  orderFields,
  readFieldParam,
  removeField,
  upsertField,
} from './types'

const check = (id: string): TemplateField => ({ id, type: 'check', label: id, required: true })
const fields = [check('a'), check('b'), check('c')]

describe('field ids', () => {
  it('slugs the label without accents', () => {
    expect(fieldIdFrom('Leitura do contador', new Set())).toBe('leitura-do-contador')
    expect(fieldIdFrom('Nível de óleo verificado', new Set())).toBe('nivel-de-oleo-verificado')
  })

  it('stays unique and never empty', () => {
    expect(fieldIdFrom('Notas', new Set(['notas', 'notas-2']))).toBe('notas-3')
    expect(fieldIdFrom('???', new Set())).toBe('campo')
  })
})

describe('field list edits', () => {
  it('replaces in place or appends', () => {
    expect(upsertField(fields, { ...check('b'), label: 'B' }).map((f) => f.label)).toEqual([
      'a',
      'B',
      'c',
    ])
    expect(upsertField(fields, check('d')).map((f) => f.id)).toEqual(['a', 'b', 'c', 'd'])
  })

  it('removes, moves and reorders', () => {
    expect(removeField(fields, 'b').map((f) => f.id)).toEqual(['a', 'c'])
    expect(moveField(fields, 'b', 'up').map((f) => f.id)).toEqual(['b', 'a', 'c'])
    expect(moveField(fields, 'a', 'up').map((f) => f.id)).toEqual(['a', 'b', 'c'])
    expect(orderFields(fields, ['c', 'a']).map((f) => f.id)).toEqual(['c', 'a', 'b'])
  })

  it('reads the field parameter', () => {
    expect(readFieldParam('new', fields)).toBe('new')
    expect(readFieldParam('b', fields)).toEqual(check('b'))
    expect(readFieldParam('zz', fields)).toBeNull()
  })
})
