# InoTooL

The maintenance log for the spinning floor: machines, schedules, guides, logs and health.
Built by NortBrand for INOVAFIL — Fiação S.A. It is one responsive, installable web app for the
workshop laptop, the section tablets and técnicos' phones, in Portuguese (default) and English.

- **Source of truth:** [`docs/technical-architecture-brief.md`](docs/technical-architecture-brief.md)
- **Design:** [`docs/design-direction-brief.md`](docs/design-direction-brief.md) and Figma
  `YU4eWtBYunGGq7Q7LrWKIK` (start at **06 — Handoff**)
- **Working rules for contributors and Claude Code:** [`CLAUDE.md`](CLAUDE.md)
- **Decisions:** [`docs/adr/`](docs/adr/) · **Guides:** [`docs/guides/`](docs/guides/README.md) ·
  **Tech debt:** [`docs/tech-debt.md`](docs/tech-debt.md)

## Requirements

| Tool            | Version              | Notes                                                                         |
| --------------- | -------------------- | ----------------------------------------------------------------------------- |
| Node.js         | 26.13.1 (Active LTS) | Pinned in `.nvmrc`; `fnm use` or `nvm use`                                    |
| pnpm            | 12.23.0              | Pinned in `packageManager`; `npm i -g pnpm@12.23.0` (Node 26 has no Corepack) |
| Docker          | Desktop running      | Needed for the local Supabase stack                                           |
| Git, GitHub CLI | recent               | Tickets and pull requests go through `gh`                                     |

The Supabase CLI is a dev dependency, so there is nothing to install globally.

## Setup

```bash
fnm use                       # or: nvm use — reads .nvmrc
pnpm install
pnpm db:start                 # starts local Supabase in Docker and prints its URL and keys
cp .env.example apps/web/.env.local
# fill apps/web/.env.local: the local URL and publishable/secret keys from `pnpm db:start`,
# and generate DISPATCHER_SECRET / NAO_FUI_EU_TOKEN_SECRET with `openssl rand -hex 32`
pnpm dev                      # http://localhost:3000
```

The server validates its environment at startup and stops with a list of any missing or invalid
variables. Variables, and which ones are public, are documented in `.env.example` and
`apps/web/lib/env/schema.ts`.

## Commands

| Command                             | What it does                                                                          |
| ----------------------------------- | ------------------------------------------------------------------------------------- |
| `pnpm dev`                          | Next.js dev server (Turbopack)                                                        |
| `pnpm build` / `pnpm start`         | Production build and server                                                           |
| `pnpm typecheck`                    | `tsc` in every workspace package                                                      |
| `pnpm lint`                         | ESLint (strict, type-aware), zero warnings allowed                                    |
| `pnpm format` / `pnpm format:check` | Prettier write / check                                                                |
| `pnpm test`                         | Vitest unit tests (packages and app)                                                  |
| `pnpm test:e2e`                     | Playwright on a production build: Chromium at 1440, 1024 and 390, plus WebKit locally |
| `pnpm check:bundle-secrets`         | After a build, fails if a server secret reached client output                         |
| `pnpm check:release`                | Strict pre-launch guard: translations, placeholders, markers, Figma spacing, tokens   |
| `pnpm db:start` / `db:stop`         | Start or stop local Supabase                                                          |
| `pnpm db:reset`                     | Re-apply migrations and the development seed                                          |
| `pnpm db:test`                      | pgTAP database tests                                                                  |
| `pnpm db:types`                     | Regenerate `packages/db-types` from the local database                                |

## Repository

```
apps/web/              Next.js app: app/ routes, components/, lib/, i18n/, messages/ (pt, en), e2e/
packages/domain/       pure TypeScript: scheduling, due states, health, permission rules
packages/validation/   Zod schemas shared by client, server and sync
packages/db-types/     generated Supabase types (never edited by hand)
packages/emails/       React Email templates, PT and EN
supabase/              config.jsonc, migrations/, seed.sql (development only), tests/ (pgTAP)
docs/                  briefs, adr/, guides/, tech-debt.md, ownership.md
```

## Workflow

Every change follows `Ticket → Branch → Implement → Validate → Push → Pull Request →
Walkthrough → Review → Merge → Close` (CLAUDE.md, nb-se 100.1). Branches are
`<type>/<issue>-<slug>`, commits use Conventional Commits with the issue number, and PRs are
squash-merged after the lead's approval. A pre-commit hook formats and lints the staged files.
