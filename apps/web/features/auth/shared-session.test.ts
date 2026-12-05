import { describe, expect, it } from 'vitest'

import {
  countdownVisible,
  E2E_SHARED_IDLE_MS,
  heartbeatDue,
  minutesLeft,
  remainingMs,
  SHARED_IDLE_MS,
  sharedIdleMs,
} from './shared-session'

const MIN = 60_000

describe('shared session timing', () => {
  it('is 15 minutes, shorter only in e2e', () => {
    expect(sharedIdleMs(false)).toBe(15 * MIN)
    expect(sharedIdleMs(true)).toBe(E2E_SHARED_IDLE_MS)
  })

  it('counts down from the last use and stops at zero', () => {
    expect(remainingMs(0, 10 * MIN, SHARED_IDLE_MS)).toBe(5 * MIN)
    expect(remainingMs(0, 20 * MIN, SHARED_IDLE_MS)).toBe(0)
  })

  it('shows the countdown only in the last 5 minutes', () => {
    expect(countdownVisible(6 * MIN, SHARED_IDLE_MS)).toBe(false)
    expect(countdownVisible(5 * MIN, SHARED_IDLE_MS)).toBe(true)
  })

  it.each([
    [5 * MIN, 5],
    [4 * MIN + 1, 5],
    [61_000, 2],
    [30_000, 1],
    [0, 1],
  ])('%i ms left reads as %i min', (remaining, minutes) => {
    expect(minutesLeft(remaining)).toBe(minutes)
  })

  it('beats at most once a minute', () => {
    expect(heartbeatDue(0, 59_000, SHARED_IDLE_MS)).toBe(false)
    expect(heartbeatDue(0, 60_000, SHARED_IDLE_MS)).toBe(true)
    expect(heartbeatDue(0, E2E_SHARED_IDLE_MS / 4, E2E_SHARED_IDLE_MS)).toBe(true)
  })
})
