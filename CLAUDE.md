# InoTooL — Project Context for Claude Code

This file is the standing context for every session in this repository. The approved
Technical Architecture Brief is the source of truth: `docs/technical-architecture-brief.md`.
The design source is the Design Direction Brief v1.4 (`docs/design-direction-brief.md`) and
Figma (below).

If anything here conflicts with a later instruction from the lead, ask before acting.

## Project

- **Client:** INOVAFIL — Fiação S.A. (spinning mill, Portugal). **Product:** InoTooL, the
  maintenance log for the spinning floor: machines, schedules, guides, logs and health.
- **Primary action:** a técnico opens a due task, does the work and saves the log; the task
  is Done on save, no sign-off (brief §2, §4).
- **Launch:** Friday 29 January 2027. Week 1 starts Thursday 3 December 2026. Reduced work
  and no production deploys 21 December – 1 January. Every date change is a `|DOCS|` ticket
  that updates this line.
- **Milestones:** M1 Foundation (3–11 Dec) · M2 Access and team (9–18 Dec) · M3 Floor model
  (14 Dec–8 Jan) · M4 Worker flow (4–15 Jan) · M5 Team Lead and Consulta (11–22 Jan) ·
  M6 Launch (18–29 Jan). Scope per milestone: brief §26. Cut line if late: brief §2.
- **Platforms:** one responsive, installable web app (PWA) for the workshop laptop, section
  tablets and phones (ADR-001). Native app is phase 2.
- **Breakpoints (from Figma):** phone 390 (bottom tab bar), tablet 1024 (rail; right panel as
  a sheet), desktop 1280–1440 (full shell; below 1440 the right panel floats over content).

## Skills

Skills live in `.claude/skills/`:

- **nb-se**: all engineering work, including section 100.1 Delivery Workflow.
- **nb-de, emil, motion**: UI polish, component feel and animation. Motion values follow the
  Motion spec, Figma Foundations › 06 Motion (`74:2`), and brief §13 of the design brief.
- **design-engineer**: Figma-to-code and frontend review. Its library suggestions are options;
  this project has decided: no client data-fetching library, no global store, no ORM, Motion
  (not GSAP) for animation.

Project decisions in this file take precedence over any skill default. If a skill conflicts
with this file, flag the conflict instead of resolving it silently.

Note on nb-se multi-tenancy (sections 42–44, 89): InoTooL is **single tenant** (ADR-002).
There is no `business_id`. Apply those sections as **role and sector isolation**: a técnico
must never read or write outside what their role and sector access allow, enforced by RLS.

## Design source (Figma)

File key `YU4eWtBYunGGq7Q7LrWKIK`. Read **06 — Handoff** (frame `180:800`) before building any
UI. UI copy in Figma is Portuguese; the app ships PT and EN.

| Page | Node |
| --- | --- |
| 00 — Cover | `11:2` |
| 01 — Foundations (Brand `11:26`, Colour `12:2`, Typography `13:2`, Spacing and shape `15:2`, Layout `15:103`, Motion `74:2`, Accessibility `15:187`) | `11:3` |
| 02 — Components (43 sets, 49 icons) | `16:2` |
| 03 — Patterns (panels, states: empty, loading, error, offline, sign-in) | `45:1625` |
| 04 — Templates (desktop, iPad, phone) | `62:2` |
| 05 — Screens · Acesso (AC-01…06; sign-in errors table `166:159`) | `45:1626` |
| 05 — Screens · Team Lead (TL-01…16) | `28:2` |
| 05 — Screens · Técnico (TC-01…14) | `45:1627` |
| 05 — Screens · Consulta (CO-01…02) | `156:2` |
| 05 — Screens · Notificações (N-01…06) | `71:2` |
| 06 — Handoff (index, flows, rules) | `179:7286` |

Never invent colours, type sizes, spacing, radii or shadows. A value missing from Figma is
logged in `docs/tech-debt.md` with its Figma node and raised with design.

**Changes approved after the handoff** (Design requests doc R1–R8,
https://claude.ai/artifact/JS7NwZjCDKKNnXZb39yrM1): WhatsApp is phase 2, so the AC-06 /
TC-13 WhatsApp card becomes a push card and N-03 becomes push copy; PWA icons and install
prompt; 404, error and Privacy pages; sign-in photo placeholder; offline-conflict state;
"log voided" notice; PDF export layouts. Until a request lands in Figma, build the nearest
drawn pattern and log it as tech debt.

## Stack

Next.js (App Router) · React · TypeScript strict · Tailwind CSS · shadcn/ui + Radix · Lucide ·
Motion (`motion/react`) · Sonner · next-intl (PT default, EN) · React Hook Form + Zod ·
Supabase (PostgreSQL, Auth, Storage, pg_cron, pg_net) · Resend + React Email · web-push
(VAPID) · Serwist (`@serwist/turbopack`, service worker) + idb (offline queue) ·
@react-pdf/renderer · Vitest · pgTAP · Playwright + axe · pnpm workspaces.

Pinned in K0 (28 Nov 2026): Node 26.13.1 Active LTS (`.nvmrc`, `engines`), pnpm 12.23.0
(`packageManager`), Next.js 16.4.6, React 19.3.1, Tailwind 4.3.5 (CSS-first `@theme`, no
`tailwind.config`). TypeScript 6.0.3 and ESLint 9.39.5 are held back from the latest majors
until `typescript-eslint` and `eslint-config-next` support them (TD-011). Next.js 16 uses
`proxy.ts`, not `middleware.ts`, and has no `next lint`.

Framework versions may be newer than Claude's training data: read the framework's own docs for
the installed version (for Next.js, `AGENTS.md` and `node_modules/next/dist/docs/`) before
writing code.

### Decisions (ADRs in `docs/adr/`)

- **ADR-001 One PWA for every device.** Next.js responsive web app, installable; native Expo
  app only if a phase-2 trigger in brief §17 is met.
- **ADR-002 Single tenant.** One company; access by role (`tecnico`, `team_lead`, `consulta`)
  plus per-sector grants, enforced by RLS.
- **ADR-003 Supabase.** Rule-bearing writes (logs, corrections, voids, readings, plan
  changes) go through `security definer` functions that check permission and rules in one
  transaction. Publishable/secret API keys, not the retired anon/service_role keys.
- **ADR-004 pnpm monorepo.** `apps/web` + `packages/domain`, `validation`, `db-types`,
  `emails`. No Turborepo for now.
- **ADR-005 Sign-in = company email + work ID, no password or code** (client decision). A
  server-side check issues a normal Supabase session; lockout, neutral errors, 15-min
  shared-device sign-out, new-device email, "Não fui eu". Accepted risk.
- **ADR-006 No payments.** Internal tool.
- **ADR-007 Notifications.** Outbox table → dispatcher Route Handler → Resend (email, always on)
  and web push (optional, per device). WhatsApp is phase 2 as another provider.
- **ADR-008 Offline.** Service worker + IndexedDB queue; every log, online or offline, is sent
  through `POST /api/sync/logs`, idempotent on the device-generated log UUID, in recorded
  order. First log to reach the server closes the task; later ones are stored as extra logs
  and flagged for Team Lead review. Service worker via `@serwist/turbopack` (Route Handler,
  esbuild), since `@serwist/next` needs webpack.
- **ADR-009 Versioned templates.** Logs keep the template version they were saved with.
- **ADR-010 Operating hours as append-only readings** with a source (manual or MQTT) and a
  stable machine `external_key` for future MQTT topics.
- **ADR-011 Vercel + Supabase.** Vercel project `inotool` in NortBrand's Pro team; production
  branch `release`, so `main` deploys as a fixed preview; production builds skipped until M6
  (`docs/guides/deployments.md`). Supabase on free tiers until the 15 January review.
- **ADR-012 i18n:** next-intl, locale from the profile cookie, no locale in URLs.
- **ADR-013 Audit PDFs** with @react-pdf/renderer in a Node Route Handler.
- Not used, on purpose: CMS, global state library, client data-fetching library, ORM,
  Supabase Realtime (v1), Supabase Edge Functions (v1), Vercel Cron, analytics.

### Rendering

- Every screen is behind sign-in and user-specific: dynamic, server-rendered. The sign-in shell,
  404 and Privacy are public but also dynamic, because the locale comes from a cookie
  (ADR-012). The offline page is precached by the service worker in the device's language.
- Server Components fetch; Server Actions mutate; small client islands only (log form,
  panels and sheet, command search, push card, sync status).
- Selected machine, open panel and filters live in the URL so emails and push can deep-link.
- Never cache user-specific data across users.

## Repository layout

```
apps/web/              Next.js app: app/ routes, components/, features/<feature>/, lib/, service worker, messages/ (pt, en)
packages/domain/       pure TypeScript: scheduling, due states, health, permission rules, log-field schema builder
packages/validation/   Zod schemas shared by client, server and sync
packages/db-types/     generated Supabase types (never hand-edited)
packages/emails/       React Email templates, PT and EN
supabase/              migrations/, seed.sql (development only), tests/ (pgTAP), config.jsonc
docs/                  technical-architecture-brief.md, design-direction-brief.md, adr/, guides/, tech-debt.md, ownership.md
.claude/skills/        project copy of NortBrand skills
```

## Content, translation and assets

- **Copy:** message files in `apps/web/messages/{pt,en}.json`; Figma copy is draft until the
  final PT copy date, 18 December 2026.
- **Translation:** EN in two batches, 18 December 2026 and 13 January 2027 (translator named in
  the design requests doc). Untranslated keys are pseudo-localised and fail the release guard.
  Both languages must fit every label and button without cutting.
- **Images:** every image is in the register `docs/guides/images.md` (source, licence, alt
  text) from the commit that adds it. No floor photos yet: the sign-in panel uses the design's
  placeholder. AI-generated images are flagged as tech debt. INOVAFIL's brand never appears.

## Data model

- Tables (brief §9): profiles, sectors, working_areas, sector_access, machine_templates,
  template_versions, plans, machines, guides, machine_notes, tasks, maintenance_logs,
  log_revisions, hour_readings, app_devices, app_sessions, sign_in_attempts,
  push_subscriptions, notification_prefs, notifications.
- Machine names repeat across areas: `unique (working_area_id, name)`; every list, email, push
  and PDF shows the area prefix, e.g. "F1 · Lam1". Never assume number sequences.
- Times are `timestamptz` (UTC). Business timezone **Europe/Lisbon** for day-based due dates,
  the 06:00 overdue sweep and display.
- Hours readings are append-only; a manual reading below the latest earlier reading is
  rejected; any new reading recomputes hour-based deadlines.
- Corrections write a `log_revisions` row with a required reason; voids keep the log,
  marked voided, and restore the previous deadline.
- RLS on every table. pgTAP covers every policy per role and sector.
- All schema changes go in migrations. Seed data is development-only and never runs in
  production.
- Rate limit sign-in in Postgres: 5 failures per email or IP → 5-minute pause.

## Key flows

- **Sign-in:** email + work ID → Zod → rate limit → active profile lookup, constant-time work
  ID check → server-issued Supabase session → `app_sessions` row → new-device email if the
  device is new (not on the very first sign-in). Errors per Figma `166:159`, never revealing
  which field is wrong. Guide: `docs/guides/auth.md`.
- **Log maintenance:** log form built from the task's template version → Zod (client and
  server) → IndexedDB queue → `/api/sync/logs` → `security definer` function (permission,
  conflict rule, task closed, next cycle opened, hours reading stored) → health updated →
  "Guardar registo" motion sequence. Offline: TC-11 state, pending counter. Guide:
  `docs/guides/logging-and-sync.md`.
- **Scheduling:** plan intervals by days, hours or both, each with its own warning window;
  `pg_cron` every 15 min recomputes due states and enqueues notifications; daily overdue
  sweep 06:00 Lisbon. Guide: `docs/guides/scheduling.md`.
- **Notifications:** domain event → `notifications` outbox (unique dedupe key per recipient and
  channel) → dispatcher Route Handler (Resend, web push) → status; failures shown on the task
  as "Aviso não entregue". Guide: `docs/guides/notifications.md`.
- **"Não fui eu":** single-use signed link → revoke all sessions for that user → email Team
  Lead with logs made in that session → TL-15 review. Guide: `docs/guides/auth.md`.

## Environment variables

Public: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_…`),
`NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SENTRY_DSN` (optional; a DSN is
public by design).
Server-only: `SUPABASE_SECRET_KEY` (`sb_secret_…`), `RESEND_API_KEY`, `EMAIL_FROM`,
`EMAIL_TEST_INBOX`, `EMAIL_DELIVERY` (`live` only on production; docs/guides/notifications.md),
`CSP_MODE` (`enforce` / `report-only`; docs/guides/security.md),
`VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `DISPATCHER_SECRET`, `NAO_FUI_EU_TOKEN_SECRET`,
`SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` (build-time, source maps;
docs/guides/observability.md). Test only: `E2E_MODE` (set by Playwright, never on
Vercel). All validated with Zod at startup (`apps/web/lib/env/`,
`instrumentation.ts`). Supabase's legacy anon/service_role keys are retired (ADR-003).

- Never prefix a secret with `NEXT_PUBLIC_`. Never commit `.env*`. Keep `.env.example`
  current, with no values. CI fails if the secret key, or any server-only variable name,
  appears in client output (`pnpm check:bundle-secrets`).
- Until the `inovafil.pt` DNS is configured, email only goes to the NortBrand test inbox.

## Accessibility

- WCAG 2.2 AA. Health is always colour + icon + word, never colour alone. Red only for
  overdue.
- One H1 per page; 44 px tap targets on touch; 16 px inputs on phones; errors pair an icon with
  text and are announced; focus moves to the first field in error; dialog focus starts on
  "Cancelar"; focus never hidden under a fixed layer; reduced motion = opacity only, 150 ms.

## Service plans

| Service | Plan | Why | Review by |
| --- | --- | --- | --- |
| Vercel | Pro (NortBrand team, existing) | Project added to NortBrand's team; no extra seat | 15 Jan 2027 |
| Supabase | Free (staging + production) | Build phase; free projects pause when idle and have no daily backups | 15 Jan 2027 |
| Resend | Free (3,000/month, 100/day) | About 20 técnicos: a busy day can approach 100 (brief §24) | 15 Jan 2027, then monthly |
| Sentry | Developer (free), EU region, under the InoTooL Gmail | Errors only (no tracing, no Replay); 5,000 errors/month | 15 Jan 2027 |
| GitHub | Free, private repo | 2,000 Actions min/month | At 70 % usage |

Free tiers are logged here and in `docs/tech-debt.md` with a review date. Accounts are held by
NortBrand during the build and transferred to INOVAFIL at handoff (`docs/ownership.md`).
Supabase is in an INOVAFIL organization under a dedicated InoTooL account (NortBrand's
organization had reached its free-project limit); team members join it as Developer
(`docs/guides/environments.md`). The GitHub repository is on the lead's personal account (NortBrand has no GitHub organization).

## Confirmed assumptions

- One company, one site, Europe/Lisbon; three rotating shifts, 24/7.
- One Wi-Fi network on the floor: offline is a normal condition, not an edge case.
- Technicians have company email addresses; work ID is printed on their badge.
- Company phones and section tablets, mixed iOS and Android [assumed: recent OS].
- About 20 técnicos (confirmed 5 Dec 2026); Team Lead and Consulta counts to confirm (brief Q2).
- Machines, templates and plans are created in the app by the Team Lead; no import.
- No past paper logs to import.
- PDF export is in v1.

## Commands (keep accurate as scripts are added)

```
pnpm dev / typecheck / lint / format / format:check / test / test:e2e / build
pnpm check:bundle-secrets                          # after build: no server secrets in client output
pnpm db:start / db:stop / db:reset / db:test / db:types   # Supabase CLI wrappers
pnpm check:release                                 # strict pre-launch guard (docs/guides/ci.md)
```

## Workflow rules (nb-se 100.1)

```
Ticket → Branch → Implement → Validate → Push → Pull Request → Walkthrough → Review → Merge → Close
```

- **Tickets:** GitHub Issues via `gh`. Title `|TAG| Imperative summary`, tag also as a label.
  Body: context, scope, out of scope, acceptance criteria, links (brief section, Figma node).
  Each phase is a milestone; propose the phase's ticket list and wait for approval before
  creating issues.
- **Branches:** one per ticket from up-to-date `main`, `<type>/<n>-<slug>`. Never commit to
  `main`.
- **Commits:** Conventional Commits with a scope and the ticket, e.g.
  `feat(logs): add log form from template version (#23)`. Every commit builds.
- **CI (every PR):** install, typecheck, lint, format:check, unit, build, bundle secret check.
  Database tests when `supabase/**` changes. E2E on PRs labelled `e2e` and before each
  milestone closes. Local only: WebKit. Guide: `docs/guides/ci.md`.
- **Repository:** private, on the lead's personal GitHub account; transferred at handoff.
- **Repository visibility:** private. The lead may make it public to save Actions minutes;
  if so, no secrets or personal data in the repo, and returning to private is a launch
  checklist item.
- **Validate before pushing:** typecheck, lint, format:check, unit, build; db tests when the
  schema changed; e2e when screens or flows changed. Check every acceptance criterion and the
  definition of done. Report real output.
- **Pull request:** one per ticket, title = ticket title. Body: `Closes #n`, what and why,
  screenshots at 1440, 1024 and 390, in PT and EN, for UI; how it was tested; deviations and
  tech debt.
- **Walkthrough:** after the PR is open, explain it as if to a junior developer: what was
  built, runtime flow, files, decisions, trade-offs, how to extend. Post it in the conversation
  and save it in the same PR under `docs/guides/<topic>.md` (by topic, not by ticket; keep
  `docs/guides/README.md` listing every guide).
- **Merge:** squash, only after the lead's explicit approval. Delete the branch and confirm the
  ticket closed.
- **Narration:** `Ticket #23 — |FRONTEND| Build card components UI · Step 3/7 · Validate`. One
  ticket at a time unless parallel work is approved.
- **Approvals.** Not needed: pushing branches and opening PRs for approved tickets. Needed: the
  phase ticket list, every merge, new remote repos/cloud projects/accounts, remote migrations,
  DNS, repo visibility, anything that costs money.
- **Before writing code:** inspect what exists and extend it.
- **Dependencies:** a dependency not in the brief (§20) needs a stated reason and approval.
- **Tech debt:** every shortcut in `docs/tech-debt.md` with reason, risk and follow-up.

## Definition of done (per ticket)

- Acceptance criteria met; typed with no `any`; validated on the server.
- Permissions enforced in the database (RLS or `security definer` function) and covered by
  pgTAP when the ticket touches data access.
- Minimal server/client boundary; no user data cached across users.
- Loading, empty, error and offline states present where the screen has them in Figma
  (03 — Patterns).
- Responsive at 1440, 1024 and 390; no horizontal overflow at 390 in the longer language.
- Keyboard and screen-reader accessible; axe clean; one H1.
- Reduced motion respected.
- PT and EN both complete for every new string.
- Tests added or updated; new screens added to the shared test harness.
- README, `docs/tech-debt.md`, the image register and this file updated when affected.
- Walkthrough posted and its guide added or updated.
- Typecheck, lint, format:check, tests and build pass.
