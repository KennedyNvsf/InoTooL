import { describe, expect, it } from 'vitest'

import { PSEUDO_EXPANSION, pseudoLocalise, pseudoLocaliseMessages } from './pseudo'

describe('pseudoLocalise', () => {
  it('accents letters and makes the text at least 30 % longer', () => {
    const source = 'Save the maintenance log'
    const result = pseudoLocalise(source)

    expect(result.startsWith('Sávé thé máíñtéñáñçé lóg')).toBe(true)
    expect(result.length).toBeGreaterThanOrEqual(Math.ceil(source.length * (1 + PSEUDO_EXPANSION)))
  })

  it('pads with short words so the text can wrap', () => {
    const result = pseudoLocalise('A fairly long label for a button on the floor tablet')
    const padding = result.slice(result.indexOf(' ~'))

    for (const word of padding.trim().split(' ')) expect(word.length).toBeLessThanOrEqual(4)
  })

  it('keeps ICU arguments, plural syntax and # unchanged', () => {
    const result = pseudoLocalise('{count, plural, one {# task due} other {# tasks due}} in {area}')

    expect(result).toMatch(
      /^\{count, plural, one \{# tásk dúé\} other \{# tásks dúé\}\} íñ \{area\}/,
    )
  })

  it('keeps rich-text tags unchanged', () => {
    expect(pseudoLocalise('Open <link>the guide</link>')).toMatch(/^Ópéñ <link>thé gúídé<\/link>/)
  })

  it('leaves an empty string empty', () => {
    expect(pseudoLocalise('')).toBe('')
  })
})

describe('pseudoLocaliseMessages', () => {
  it('transforms every string and keeps keys and nesting', () => {
    const result = pseudoLocaliseMessages({ app: { name: 'InoTooL' }, title: 'Machines' })

    expect(Object.keys(result)).toEqual(['app', 'title'])
    expect(result.app.name.startsWith('ÍñóTóóL')).toBe(true)
    expect(result.title.startsWith('Máçhíñés')).toBe(true)
  })
})
