import { describe, expect, it } from 'vitest'

import { nextBatch, queueStatus, sortResults, type QueueEntry } from './queue-logic'

const ME = 'me'

function entry(
  id: string,
  recordedAt: string,
  extra: Partial<Pick<QueueEntry, 'authorId' | 'state' | 'queuedAt'>> = {},
): QueueEntry {
  return {
    log: { id, taskId: 't', templateVersionId: 'v', values: {}, recordedAt },
    authorId: extra.authorId ?? ME,
    summary: {
      taskId: 't',
      machineLabel: 'F2 · Cont4',
      title: 'Lubrificação',
      authorName: 'J. Ferreira',
      recordedAt,
      hours: null,
      durationMinutes: null,
      notes: null,
      checks: { done: 0, total: 0 },
      values: [],
    },
    queuedAt: extra.queuedAt ?? '2026-12-22T10:00:00.000Z',
    state: extra.state ?? 'pending',
  }
}

describe('nextBatch', () => {
  it('sends my pending logs in recorded order', () => {
    const batch = nextBatch(
      [
        entry('b', '2026-12-22T10:00:00+00:00'),
        entry('a', '2026-12-22T09:00:00+01:00'),
        entry('c', '2026-12-22T09:30:00Z'),
      ],
      ME,
    )
    expect(batch.map((log) => log.id)).toEqual(['a', 'c', 'b'])
  })

  it("never sends another person's logs or refused ones", () => {
    const batch = nextBatch(
      [
        entry('theirs', '2026-12-22T08:00:00Z', { authorId: 'other' }),
        entry('refused', '2026-12-22T08:00:00Z', { state: 'failed' }),
        entry('mine', '2026-12-22T09:00:00Z'),
      ],
      ME,
    )
    expect(batch.map((log) => log.id)).toEqual(['mine'])
  })

  it('caps a request at 50 logs', () => {
    const many = Array.from({ length: 60 }, (_, i) =>
      entry(`l${String(i)}`, new Date(Date.UTC(2026, 11, 1, 0, i)).toISOString()),
    )
    expect(nextBatch(many, ME)).toHaveLength(50)
  })
})

describe('sortResults', () => {
  it('drops what the server has, flags conflicts and keeps refusals', () => {
    expect(
      sortResults([
        { id: 'a', status: 'saved', nextTaskId: null },
        { id: 'b', status: 'duplicate', nextTaskId: null },
        { id: 'c', status: 'extra', nextTaskId: null },
        { id: 'd', status: 'retry' },
        { id: 'e', status: 'hoursBelowPrevious' },
        { id: 'f', status: 'invalid', errors: { x: 'required' } },
      ]),
    ).toEqual({
      done: ['a', 'b', 'c'],
      conflicts: ['c'],
      failed: [
        { id: 'e', failure: 'hoursBelowPrevious' },
        { id: 'f', failure: 'invalid' },
      ],
    })
  })
})

describe('queueStatus', () => {
  const now = new Date('2026-12-22T23:00:00Z')

  it('counts only my logs', () => {
    const noon = new Date('2026-12-22T12:00:00Z')
    expect(
      queueStatus(
        [
          entry('a', 'x'),
          entry('b', 'x', { state: 'failed' }),
          entry('c', 'x', { authorId: 'other' }),
        ],
        ME,
        noon,
      ),
    ).toEqual({ pending: 1, failed: 1, stale: false })
  })

  it('warns after 12 hours pending', () => {
    expect(
      queueStatus([entry('a', 'x', { queuedAt: '2026-12-22T10:59:00Z' })], ME, now).stale,
    ).toBe(true)
    expect(
      queueStatus([entry('a', 'x', { queuedAt: '2026-12-22T11:01:00Z' })], ME, now).stale,
    ).toBe(false)
  })
})
