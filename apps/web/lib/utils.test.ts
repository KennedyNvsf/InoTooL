import { describe, expect, it } from 'vitest'

import { cn } from './utils'

describe('cn', () => {
  it('keeps the last of two conflicting text styles', () => {
    expect(cn('type-body', 'type-label')).toBe('type-label')
  })

  it('keeps the last of two conflicting token colours', () => {
    expect(cn('text-text-primary', 'text-text-secondary')).toBe('text-text-secondary')
  })

  it('drops falsy values', () => {
    expect(cn('p-4', false, undefined, 'rounded-md')).toBe('p-4 rounded-md')
  })
})
