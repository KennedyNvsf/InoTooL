import { describe, expect, it } from 'vitest'

import { resolveLocale } from './locale'

describe('resolveLocale', () => {
  it('uses the cookie when it holds a shipped locale', () => {
    expect(resolveLocale('en')).toBe('en')
    expect(resolveLocale('pt')).toBe('pt')
  })

  it('falls back to Portuguese when the cookie is missing or unknown', () => {
    expect(resolveLocale(undefined)).toBe('pt')
    expect(resolveLocale('fr')).toBe('pt')
    expect(resolveLocale('')).toBe('pt')
  })
})
