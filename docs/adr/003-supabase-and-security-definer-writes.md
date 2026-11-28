# ADR-003 — Supabase; rule-bearing writes through security-definer functions

Status: accepted · 28 November 2026 · amended 28 November 2026 (API keys) · brief §6, §8

## Context

The data is relational at its core (sector → area → machine → plan → task → log). It needs
row-level permissions, private file storage for guide PDFs and scheduled jobs, with a small
operational footprint.

## Decision

Use Supabase: PostgreSQL, Auth, Storage, `pg_cron` and `pg_net`. Every schema change is a
migration in `supabase/migrations`. Writes that carry rules go through `security definer`
functions that check permission and rules in one transaction: logs, corrections, voids, hour
readings and plan changes. Plain reads use RLS.

**Amendment (API keys).** Supabase retires the legacy `anon` and `service_role` keys by the end
of 2026, and projects restored after a pause no longer get them. InoTooL uses the new keys:
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_…`) in the browser and
`SUPABASE_SECRET_KEY` (`sb_secret_…`) on the server. Sessions are verified with `getClaims()`
against asymmetric JWT signing keys.

## Alternatives

- **Postgres plus a custom API and auth:** more to build and run in a two-month build.
- **An ORM with application-level transactions:** rules would live outside the database, and
  RLS would be bypassed by a privileged connection.

## Reasoning

Rules live next to the data and hold for every client: web, the sync endpoint and a future
native app.

## Consequences

- No Supabase Realtime or Edge Functions in v1.
- The secret key is used only in server modules (`lib/env/server.ts` imports `server-only`).
  CI fails if it, or its name, appears in client output.
