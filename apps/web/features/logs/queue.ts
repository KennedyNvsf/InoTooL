'use client'

import type { SyncResult } from '@inotool/validation'
import { openDB, type DBSchema, type IDBPDatabase } from 'idb'

import { nextBatch, sortResults, type QueueEntry } from './queue-logic'

/**
 * The device's log queue (ADR-008, #92): IndexedDB through `idb`, one store keyed by the log's
 * device-generated id. Every log is put here before it is sent, so nothing typed is lost when
 * the connection drops mid-request. The server is idempotent on that id, so sending the same
 * log twice never saves it twice.
 */

type QueueDb = DBSchema & {
  logs: { key: string; value: QueueEntry }
}

const DB_NAME = 'inotool-sync'
const STORE = 'logs'

/** Fired on `window` whenever the queue changes, so the counter and panels can re-read it. */
export const QUEUE_EVENT = 'inotool:queue'

let db: Promise<IDBPDatabase<QueueDb>> | null = null

function open(): Promise<IDBPDatabase<QueueDb>> {
  db ??= openDB<QueueDb>(DB_NAME, 1, {
    upgrade(database) {
      database.createObjectStore(STORE, { keyPath: 'log.id' })
    },
  })
  return db
}

function changed() {
  window.dispatchEvent(new Event(QUEUE_EVENT))
}

export async function readQueue(): Promise<QueueEntry[]> {
  return (await open()).getAll(STORE)
}

/** Stores a log before it is sent; asks once for storage the browser won't evict (brief §10). */
export async function enqueue(entry: QueueEntry): Promise<void> {
  await (await open()).put(STORE, entry)
  // Older Safari has no StorageManager: the queue still works, only eviction is possible.
  if ('storage' in navigator && 'persist' in navigator.storage) {
    void navigator.storage.persist().catch(() => undefined)
  }
  changed()
}

/** Takes a log off the device: the técnico fixes it in the form instead. */
export async function dropFromQueue(id: string): Promise<void> {
  await (await open()).delete(STORE, id)
  changed()
}

function readResults(body: unknown): SyncResult[] | null {
  if (typeof body !== 'object' || body === null || !('results' in body)) return null
  const { results } = body
  if (!Array.isArray(results)) return null
  return results.filter(
    (item: unknown): item is SyncResult =>
      typeof item === 'object' &&
      item !== null &&
      'id' in item &&
      typeof item.id === 'string' &&
      'status' in item &&
      typeof item.status === 'string',
  )
}

export type FlushResult = {
  /** False when nothing reached the server (no connection, server trouble). */
  reached: boolean
  results: Map<string, SyncResult>
  /** Ids saved as extra logs (offline conflict). */
  conflicts: string[]
}

let inFlight: Promise<FlushResult> | null = null

/**
 * Sends this person's pending logs, oldest recorded first, 50 per request, until the queue is
 * empty or a request fails. One flush at a time: a second call joins the running one.
 */
export function flushQueue(authorId: string): Promise<FlushResult> {
  inFlight ??= run(authorId).finally(() => {
    inFlight = null
  })
  return inFlight
}

async function run(authorId: string): Promise<FlushResult> {
  const all: FlushResult = { reached: false, results: new Map(), conflicts: [] }
  const tried = new Set<string>()
  for (;;) {
    const batch = nextBatch(await readQueue(), authorId).filter((log) => !tried.has(log.id))
    if (batch.length === 0) return all
    for (const log of batch) tried.add(log.id)

    let results: SyncResult[] | null
    try {
      const response = await fetch('/api/sync/logs', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ logs: batch }),
      })
      results = response.ok ? readResults(await response.json()) : null
    } catch {
      results = null
    }
    if (!results) return all
    all.reached = true

    const outcome = sortResults(results)
    const database = await open()
    const tx = database.transaction(STORE, 'readwrite')
    for (const id of outcome.done) void tx.store.delete(id)
    for (const { id, failure } of outcome.failed) {
      const entry = await tx.store.get(id)
      if (entry) void tx.store.put({ ...entry, state: 'failed', failure })
    }
    await tx.done
    for (const result of results) all.results.set(result.id, result)
    all.conflicts.push(...outcome.conflicts)
    changed()
  }
}
