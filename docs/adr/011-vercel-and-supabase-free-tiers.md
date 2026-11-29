# ADR-011 — Vercel and Supabase, on free tiers until the review

Status: accepted · 28 November 2026 · review Friday 15 January 2027 · brief §13, §22

## Context

The build needs hosting with a preview per pull request, plus a staging and a production
database.

## Decision

Next.js runs on Vercel (Node runtime), with a preview deployment per PR pointing at Supabase
staging. Production runs on Vercel and Supabase production. Vercel Cron is not used; scheduling
runs in `pg_cron`. During the build, both services use free plans held by NortBrand.

## Consequences

- Vercel Hobby is for non-commercial use (TD-003). Supabase Free projects pause when idle and
  have no daily backups (TD-004).
- Recommendation recorded: upgrade both production plans before launch, with prices confirmed
  at the 15 January review.
- Accounts transfer to INOVAFIL at handoff (`docs/ownership.md`).

## Amendment — 29 November 2026 (ticket #2)

- The Vercel project lives in NortBrand's existing **Pro** team, not on Hobby, so TD-003 no
  longer applies to the build phase.
- Production branch is `release`; `main` deploys as a preview with a fixed address that
  INOVAFIL open through a shareable link. Production builds are skipped by an `ignoreCommand`
  until M6. Details: `docs/guides/deployments.md`.
