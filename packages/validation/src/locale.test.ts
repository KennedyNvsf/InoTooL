import { describe, expect, it } from 'vitest'

import { DEFAULT_LOCALE, localeSchema } from './locale'

describe('localeSchema', () => {
  it('accepts the two shipped languages', () => {
    expect(localeSchema.parse('pt')).toBe('pt')
    expect(localeSchema.parse('en')).toBe('en')
  })

  it('rejects anything else, including region tags', () => {
    expect(localeSchema.safeParse('pt-PT').success).toBe(false)
    expect(localeSchema.safeParse('es').success).toBe(false)
    expect(localeSchema.safeParse(undefined).success).toBe(false)
  })

  it('defaults to Portuguese', () => {
    expect(DEFAULT_LOCALE).toBe('pt')
  })
})
