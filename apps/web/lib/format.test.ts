import { describe, expect, it } from 'vitest'

import { formatShortDate, formatTime } from './format'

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

describe('formatTime', () => {
  it('shows 24-hour Lisbon time in both languages', () => {
    // 09:47 UTC in December is 09:47 in Lisbon (winter time, UTC+0).
    expect(formatTime('2026-12-05T09:47:00Z', 'pt')).toBe('09:47')
    expect(formatTime('2026-12-05T09:47:00Z', 'en')).toBe('09:47')
  })

  it('applies summer time', () => {
    expect(formatTime('2026-07-01T21:05:00Z', 'pt')).toBe('22:05')
  })
})
