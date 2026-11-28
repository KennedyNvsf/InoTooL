# ADR-008 — Offline queue and ordered, idempotent sync

Status: accepted · 28 November 2026 · amended 28 November 2026 (Serwist for Turbopack) · brief §10

## Context

The floor has one Wi-Fi network with dead spots. A técnico must be able to save a log without a
signal, and the log must never be lost or recorded twice.

## Decision

A service worker precaches the app shell. My tasks, their machines, template versions and opened
guide PDFs are cached for reading. Every log, online or offline, goes into one IndexedDB queue
(`idb`) and is sent to `POST /api/sync/logs`, in recorded order. The endpoint is idempotent on
the device-generated log UUID. The first log to reach the server closes the task; later logs for
the same task are stored with `is_extra = true` and flagged for Team Lead review. The queue
retries on app open, on `online`, and every 30 s while items are pending. Background Sync is not
used because iOS does not support it.

**Amendment (Serwist for Turbopack).** Next.js 16 builds with Turbopack by default, and
`@serwist/next` needs webpack. The service worker uses `@serwist/turbopack` instead. It is a
Route Handler (`app/serwist/[path]/route.ts`) that bundles the worker with esbuild, and it is
registered with scope `/` through a `Service-Worker-Allowed: /` header. We keep Turbopack for
`next build` rather than opting back into webpack.

## Alternatives

- **Next.js `experimental.useOffline`:** experimental, and it retries requests rather than
  queuing domain records.
- **Workbox directly:** Serwist is its maintained successor, with Next.js integration.

## Reasoning

One path for online and offline means one set of tests and no "online-only" code that can drift.

## Consequences

- TC-11 shows "Guardado sem ligação" with a pending counter.
- The offline page is precached when the service worker installs. That request carries the
  locale cookie, so it is cached in the device's language and re-cached when the language
  changes (CLAUDE.md, Rendering).
- Persistent storage is requested; iOS eviction remains a known risk (ADR-001).
