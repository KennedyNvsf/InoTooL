# ADR-004 — pnpm monorepo

Status: accepted · 28 November 2026 · brief §19

## Context

Domain rules (scheduling, health, permissions) and schemas are shared by the web app, the sync
endpoint, email templates and possibly a future native app.

## Decision

Use pnpm workspaces with `apps/web` and the packages `domain` (pure TypeScript), `validation`
(Zod), `db-types` (generated) and `emails` (React Email). Packages export TypeScript source,
which Next.js compiles through `transpilePackages`. No Turborepo until build times justify it.
Node and pnpm are pinned with `.nvmrc`, `engines` and `packageManager`.

## Alternatives

- **A single app with folders:** works today, but makes the phase-2 native app harder.
- **Turborepo or Nx:** caching that is not needed at this size.

## Reasoning

Package boundaries keep domain code free of React and Next.js, which keeps it testable and
portable.

## Consequences

- Scripts run from the root: `pnpm -r typecheck`, a single ESLint flat config, and a single
  Vitest config with one project for the packages and one for the app.
