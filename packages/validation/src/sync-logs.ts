import { z } from 'zod'

/**
 * What a device sends to `POST /api/sync/logs` (ADR-008, #88): a batch of queued logs, each
 * with its device-generated id. Field values are checked separately against the task's template
 * version (`checkLogValues` in @inotool/domain), since the fields differ per model.
 */

/** Most logs one request carries; a queue longer than this is sent in several requests. */
export const SYNC_BATCH_MAX = 50

export const syncLogSchema = z.object({
  id: z.uuid(),
  taskId: z.uuid(),
  templateVersionId: z.uuid(),
  /** Keyed by field id; checked against the template version on the server. */
  values: z.record(z.string().max(40), z.unknown()),
  notes: z.string().max(2000).optional(),
  /** «Duração» in minutes. */
  durationMinutes: z.number().int().min(1).max(1440).optional(),
  /** When the work was done, on the device (ISO 8601 with offset). */
  recordedAt: z.iso.datetime({ offset: true }),
})
export type SyncLog = z.infer<typeof syncLogSchema>

export const syncBatchSchema = z.object({
  logs: z.array(syncLogSchema).min(1).max(SYNC_BATCH_MAX),
})
export type SyncBatch = z.infer<typeof syncBatchSchema>

/**
 * One result per log. `saved`, `duplicate` and `extra` mean the server has it: the device drops
 * it from the queue. `retry` means try again later (network or server trouble). The others need
 * the técnico: the log stays on the device with the reason.
 */
export type SyncResult =
  | { id: string; status: 'saved' | 'duplicate' | 'extra'; nextTaskId: string | null }
  | { id: string; status: 'invalid'; errors: Record<string, string> }
  | { id: string; status: 'forbidden' | 'notFound' | 'hoursBelowPrevious' | 'idTaken' }
  | { id: string; status: 'retry' }
