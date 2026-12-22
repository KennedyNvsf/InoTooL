import type { SyncLog, SyncResult } from '@inotool/validation'

/**
 * The offline queue's rules (ADR-008, brief §10, #92), kept apart from IndexedDB so they can be
 * unit tested. Every log, online or offline, goes through the queue: it is stored on the
 * device first, then sent in recorded order.
 */

/** Same as SYNC_BATCH_MAX in @inotool/validation; repeated so the client bundle stays Zod-free. */
export const QUEUE_BATCH_MAX = 50

/** Retry every 30 s while anything is pending (brief §10). */
export const QUEUE_RETRY_MS = 30_000

/** Warn when a log has waited longer than 12 h (brief §10). */
export const QUEUE_STALE_MS = 12 * 60 * 60 * 1000

/** Why the server refused a log: the técnico must act, so it stays on the device. */
export type QueueFailure = 'invalid' | 'forbidden' | 'notFound' | 'hoursBelowPrevious' | 'idTaken'

/** What the device shows for a log it hasn't sent yet (TC-11). */
export type LocalLogSummary = {
  taskId: string
  machineLabel: string
  title: string
  authorName: string
  recordedAt: string
  hours: number | null
  durationMinutes: number | null
  notes: string | null
  checks: { done: number; total: number }
  values: { label: string; value: string }[]
}

export type QueueEntry = {
  log: SyncLog
  /** The person who wrote it: only their own session sends it (shared tablets). */
  authorId: string
  summary: LocalLogSummary
  queuedAt: string
  state: 'pending' | 'failed'
  failure?: QueueFailure
}

/** The next request: this person's pending logs, oldest recorded first, at most 50. */
export function nextBatch(entries: readonly QueueEntry[], authorId: string): SyncLog[] {
  return entries
    .filter((entry) => entry.state === 'pending' && entry.authorId === authorId)
    .map((entry) => entry.log)
    .sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt))
    .slice(0, QUEUE_BATCH_MAX)
}

export type QueueOutcome = {
  /** The server has these: drop them from the device. */
  done: string[]
  /** Saved as extra logs: the task was already done elsewhere (offline conflict). */
  conflicts: string[]
  /** Refused: keep them, marked, with the reason. */
  failed: { id: string; failure: QueueFailure }[]
}

/** Sorts the server's answers. A `retry`, or a log with no answer, stays pending. */
export function sortResults(results: readonly SyncResult[]): QueueOutcome {
  const outcome: QueueOutcome = { done: [], conflicts: [], failed: [] }
  for (const result of results) {
    switch (result.status) {
      case 'saved':
      case 'duplicate':
        outcome.done.push(result.id)
        break
      case 'extra':
        outcome.done.push(result.id)
        outcome.conflicts.push(result.id)
        break
      case 'retry':
        break
      case 'invalid':
      case 'forbidden':
      case 'notFound':
      case 'hoursBelowPrevious':
      case 'idTaken':
        outcome.failed.push({ id: result.id, failure: result.status })
    }
  }
  return outcome
}

export type QueueStatus = {
  pending: number
  failed: number
  /** A pending log older than 12 h. */
  stale: boolean
}

/** The shell's counter for this person (other people's logs on a shared device don't count). */
export function queueStatus(
  entries: readonly QueueEntry[],
  authorId: string,
  now: Date,
): QueueStatus {
  const mine = entries.filter((entry) => entry.authorId === authorId)
  const pending = mine.filter((entry) => entry.state === 'pending')
  return {
    pending: pending.length,
    failed: mine.length - pending.length,
    stale: pending.some((entry) => now.getTime() - Date.parse(entry.queuedAt) > QUEUE_STALE_MS),
  }
}
