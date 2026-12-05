import { describe, expect, it } from 'vitest'

import { MAX_ATTEMPTS, retryAt } from './retry'

const now = new Date('2026-12-05T10:00:00Z')
const minutesLater = (date: Date | null) =>
  date ? (date.getTime() - now.getTime()) / 60_000 : null

describe('retryAt', () => {
  it('never retries a permanent failure', () => {
    expect(retryAt({ kind: 'permanent', message: 'x' }, 1, now)).toBeNull()
  })

  it.each([
    [1, 1],
    [2, 5],
    [3, 15],
    [4, 60],
    [5, 180],
  ])('backs off a transient failure after attempt %i by %i minutes', (attempts, minutes) => {
    expect(minutesLater(retryAt({ kind: 'transient', message: 'x' }, attempts, now))).toBe(minutes)
  })

  it(`gives up a transient failure after ${MAX_ATTEMPTS} attempts`, () => {
    expect(retryAt({ kind: 'transient', message: 'x' }, MAX_ATTEMPTS, now)).toBeNull()
  })

  it('retries a rate limit in a minute, up to the attempt limit', () => {
    expect(minutesLater(retryAt({ kind: 'rate_limited', message: 'x' }, 2, now))).toBe(1)
    expect(retryAt({ kind: 'rate_limited', message: 'x' }, MAX_ATTEMPTS, now)).toBeNull()
  })

  it('keeps retrying hourly while the quota is used up, rather than dropping the email', () => {
    expect(minutesLater(retryAt({ kind: 'quota', message: 'x' }, 20, now))).toBe(60)
  })
})
