import { describe, expect, it } from 'vitest'

import { openingPhase, SLOW_AFTER_MS } from './opening-phase'

describe('openingPhase', () => {
  it.each([
    [0, 'hidden'],
    [299, 'hidden'],
    [300, 'opening'],
    [SLOW_AFTER_MS - 1, 'opening'],
    [SLOW_AFTER_MS, 'slow'],
    [60_000, 'slow'],
  ] as const)('%i ms → %s', (elapsed, phase) => {
    expect(openingPhase(elapsed)).toBe(phase)
  })
})
