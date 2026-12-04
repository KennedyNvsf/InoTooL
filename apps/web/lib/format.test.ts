import { describe, expect, it } from 'vitest'

import { formatShortDate } from './format'

describe('formatShortDate', () => {
  it('reads day first in both languages', () => {
    expect(formatShortDate('2026-10-08T12:00:00Z', 'pt')).toBe('08/10/2026')
    expect(formatShortDate('2026-10-08T12:00:00Z', 'en')).toBe('08/10/2026')
  })

  it('uses the Lisbon calendar day, not UTC', () => {
    // 23:30 UTC on 31 July is 00:30 on 1 August in Lisbon (summer time, UTC+1).
    expect(formatShortDate('2026-07-31T23:30:00Z', 'pt')).toBe('01/08/2026')
  })
})
