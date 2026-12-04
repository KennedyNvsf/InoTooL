import { describe, expect, it } from 'vitest'

import {
  checkMarkers,
  checkMessages,
  checkPlaceholders,
  checkPseudoMessages,
  checkRemovedUtilities,
  checkSpacing,
  type SourceFile,
} from './rules.ts'

const json = (path: string, value: unknown): SourceFile => ({
  path,
  content: JSON.stringify(value),
})
const source = (content: string): SourceFile => ({ path: 'apps/web/features/x.tsx', content })

describe('messages: parity and empty values', () => {
  it('passes when both languages have the same, filled keys', () => {
    const pt = json('pt.json', { a: { b: 'Olá' } })
    const en = json('en.json', { a: { b: 'Hello' } })
    expect(checkMessages([pt, en])).toEqual([])
  })

  it('fails on a key missing in one language, naming the file and key', () => {
    const pt = json('pt.json', { a: { b: 'Olá', c: 'Adeus' } })
    const en = json('en.json', { a: { b: 'Hello' } })
    expect(checkMessages([pt, en])).toEqual([
      { rule: 'messages-parity', file: 'en.json', message: 'Missing key "a.c".' },
    ])
  })

  it('fails on an empty or blank message', () => {
    const pt = json('pt.json', { a: '  ' })
    const en = json('en.json', { a: 'Hello' })
    expect(checkMessages([pt, en])).toEqual([
      { rule: 'messages-empty', file: 'pt.json', message: 'Empty message "a".' },
    ])
  })
})

describe('messages: pseudo-localised text', () => {
  it('passes on normal text, including a single tilde', () => {
    expect(checkPseudoMessages([json('en.json', { a: 'About ~5 min' })])).toEqual([])
  })

  it('fails on the pseudo-locale padding', () => {
    expect(checkPseudoMessages([json('en.json', { a: { b: 'Págé ñót fóúñd ~~~~' } })])).toEqual([
      { rule: 'messages-pseudo', file: 'en.json', message: 'Pseudo-localised text in "a.b".' },
    ])
  })
})

describe('placeholder text', () => {
  it('passes on real copy', () => {
    expect(checkPlaceholders(source('<p>Registar manutenção</p>'))).toEqual([])
  })

  it.each(['Lorem ipsum dolor', 'Data: TBD', 'Call xxx today'])('fails on "%s"', (text) => {
    const findings = checkPlaceholders(source(`const a = 1\n<p>${text}</p>`))
    expect(findings).toHaveLength(1)
    expect(findings[0]).toMatchObject({ rule: 'placeholder-text', line: 2 })
  })
})

describe('code markers', () => {
  it('passes on ordinary words, including lowercase "todo"', () => {
    expect(checkMarkers(source('// the to-do list is a todo for nobody'))).toEqual([])
  })

  it.each(['TODO', 'FIXME', 'XXX'])('fails on %s with its line', (marker) => {
    const findings = checkMarkers(source(`const a = 1\n// ${marker}: later`))
    expect(findings).toEqual([
      {
        rule: 'code-markers',
        file: 'apps/web/features/x.tsx',
        line: 2,
        message: `"${marker}" left in the code: finish it, or log it in docs/tech-debt.md.`,
      },
    ])
  })
})

describe('spacing scale', () => {
  it('passes on Figma steps, documented drawn values and non-spacing classes', () => {
    const classes =
      'p-4 px-2.5 gap-1.5 -mt-1 desktop:p-8 pl-11 top-0 inset-y-0 right-[14.98%] w-28 h-14 size-11 bottom-1/4'
    expect(checkSpacing(source(`<div className="${classes}" />`))).toEqual([])
  })

  it.each(['p-7.5', 'gap-13', 'mt-9.5', 'tablet:px-14', '-ml-20'])('fails on %s', (cls) => {
    const findings = checkSpacing(source(`<div className="${cls}" />`))
    expect(findings).toHaveLength(1)
    expect(findings[0]?.rule).toBe('spacing-scale')
  })
})

describe('removed Tailwind defaults', () => {
  it('passes on Figma token classes', () => {
    const classes =
      'type-body rounded-md shadow-menu bg-bg-subtle text-text-primary ease-out ease-in-out text-[1rem]'
    expect(checkRemovedUtilities(source(`<div className="${classes}" />`))).toEqual([])
  })

  it.each([
    'text-sm',
    'text-2xl',
    'rounded-xl',
    'shadow-lg',
    'bg-blue-500',
    'text-neutral-600',
    'ease-in',
  ])('fails on %s', (cls) => {
    const findings = checkRemovedUtilities(source(`<div className="${cls}" />`))
    expect(findings).toHaveLength(1)
    expect(findings[0]?.rule).toBe('removed-utility')
  })
})
