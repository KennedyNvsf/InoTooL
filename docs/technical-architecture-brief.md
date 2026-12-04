# InoTooL — Technical Architecture Brief

Version 1.0 · 28 November 2026 · NortBrand Development
Status: **approved by the lead, 28 November 2026.** This file lives in the repository as
`docs/technical-architecture-brief.md`; `CLAUDE.md` is generated from it.

Sources: Design Direction Brief v1.4 (Claude Docs rev 33, copy in project docs
`inotool/design-direction-brief.md`), Figma `YU4eWtBYunGGq7Q7LrWKIK` (page 06 — Handoff,
v1.3), dev discovery with the lead on 28 November 2026, and
[InoTooL — Design requests from Development (v1)](https://claude.ai/artifact/JS7NwZjCDKKNnXZb39yrM1).

Legend: [C] confirmed · [A] assumed · [?] open

---

## 1. Project

| Item | Definition |
| --- | --- |
| Client | INOVAFIL — Fiação S.A., spinning mill, Vila Nova de Famalicão (plant), Guimarães (HQ) [C] |
| Product | InoTooL, internal maintenance log for the spinning floor: machines, schedules, guides, logs, health [C] |
| Project type | New product, replacing paper logs. No past logs to import [C] |
| Platforms | One responsive, installable web app (PWA) for the workshop laptop, section tablets and phones [C]. Native app (Expo) is phase 2, only if a trigger in §17 is met |
| Languages | Portuguese (default) and English, from day one; each person picks in their profile [C] |
| Launch | **Friday 29 January 2027** [C]. Build starts Thursday 3 December 2026 |
| Users | Técnicos, Team Leads (admin), Consulta (engineering, read-only). Three rotating shifts, 24/7 [C]. Team size "industrial" [A: under 150 accounts] |
| Starting inventory | 30 Rieter machines in 2 sectors × 2 working areas. Created in the app by the Team Lead, not imported [C] |
| INOVAFIL branding | Not shown in the app [C] |

## 2. Product

**Purpose.** No maintenance is missed, and logging one is faster than the paper form.

**Primary user action.** A técnico opens a due task, does the work, and saves the log
(task is Done on save, no sign-off) [C].

**Primary workflows** (Figma 06 — Handoff, section 3):

1. First sign-in: AC-04 → AC-05 → AC-06 → TC-02
2. Log maintenance: TC-02 → TC-03 → TC-04 → TC-05 → TC-06 (offline TC-11, correct TC-14, hours only TC-12)
3. Assign a task: TL-01 → TL-02 → TL-04 → N-01
4. Machine templates: TL-05 → TL-06 → TL-07 (remove TL-11, TL-12)
5. Team: TL-03 → TL-13
6. Sign-in alert: N-04 → N-05 → N-06 → TL-15 → TL-16
7. Correct a log: TC-06 → TC-14; Team Lead any log: TL-14
8. Consulta: CO-01 → CO-02, with PDF export

### MVP (launch, 29 January)

- Sign-in with company email + work ID; first access; profile; sessions; new-device alert and "Não fui eu".
- Team: add workers, roles, sector access, deactivate access.
- Sectors and working areas; machine templates (versioned fields, plans by days / hours / both, each with its own "a vencer" window); machines from templates.
- Guides per machine: PDF upload + optional YouTube link.
- Scheduling engine: tasks, due states, machine health.
- My tasks; task detail; guide viewer; log form from template fields; notes; hours readings (in a log or standalone).
- Corrections (24 h own, sector, Team Lead) with a required reason; void by Team Lead.
- Offline logging with ordered sync; offline conflict rule.
- Overview (Team Lead, Consulta); assign and reassign; reminders and notes; review logs.
- Notifications: email (always) + web push (optional) for assigned / due soon / overdue; new-device email.
- PDF export: one log record; machine history for a date range [C].

### Phase 2

- WhatsApp channel (Meta verification, approved templates, per-message cost) [C: moved by lead].
- Native app (Expo) if a §17 trigger is met.
- MQTT operating-hour readings from machines (data model ready now, §9).
- CSV export, dark mode, custom logo mark, floor photos.

### Cut line if the schedule slips

In this order, these move to a launch +2 weeks release; email notifications, logging,
offline and the Team Lead overview never move:
1. Machine history PDF (record PDF stays). 2. Web push (email stays). 3. Reminders on machines. 4. Offline conflict review UI (the rule itself stays in the database).

## 3. Users, roles and permissions

Three roles plus a per-sector grant. All enforced in PostgreSQL (RLS + security-definer
functions), never only in the UI.

| Capability | Técnico | Técnico + sector access | Team Lead | Consulta |
| --- | --- | --- | --- | --- |
| Read sectors, areas, machines, health, guides | Yes | Yes | Yes | Yes |
| Read tasks | Own | Own + tasks in granted sectors | All | All |
| Create a log | Tasks assigned to them | + any task in granted sectors | Any | No |
| Correct a log (reason required) | Own, ≤ 24 h after save | + any log in granted sectors | Any | No |
| Void a log (reason required) | No | No | Yes | No |
| Notes on own logs | Yes | Yes | Yes | No |
| Notes and reminders on machines | No [A] | No [A] | Yes | No |
| Record a standalone hours reading | Machines with an assigned task or in granted sectors [A] | Same | Any | No |
| Assign / reassign tasks | No | No | Yes | No |
| Team: add workers, roles, sector access, deactivate | No | No | Yes | No |
| Sectors, areas, templates, plans, machines, guides | No | No | Yes | No |
| Read history | Own + per machine | + granted sectors | All | All |
| Export PDF | No | No | Yes | Yes |
| Review logs after "Não fui eu" | No | No | Yes | No |

[A] rows are assumptions to confirm with INOVAFIL in M2 (brief §3 left machine notes open).

## 4. Functional rules (from the design brief, confirmed)

- **Task lifecycle:** Scheduled → A vencer → Due → Em atraso → Done. Done when the log is saved.
- **Plans:** due by calendar days, by operating hours, or both (whichever comes first). Each plan has its own warning window (e.g. 7 days or 150 h).
- **Plan change** recalculates deadlines for every machine on that template, from each machine's last maintenance.
- **Template field change** applies to new logs only; saved logs keep their fields (template versions).
- **Removing a plan** cancels its open tasks [C]. **Removing a field** keeps it on saved logs.
- **Correction** keeps the original in history with author, time and a required reason [C].
- **Void** keeps the log, marked voided; the machine returns to its previous deadline; the worker is told [C].
- **Hours reading** lower than the previous manual reading is rejected.
- **Offline log** stays on the device, counts as done for the técnico, syncs in order with its recorded time.
- **Offline conflict** [C]: when two logs for the same task arrive, the first to reach the server closes the task; the later one is stored as an extra log on the machine and flagged for Team Lead review.
- **Shared devices** (laptop, section tablets) sign out after 15 minutes without use [C].
- **Sign-in errors** follow the Figma table (`166:159`): never say which field is wrong; 5 failures → 5-minute pause; deactivated account message only when both fields match.
- **New-device alert:** first sign-in on an unknown device (not the very first sign-in) → email; "Não fui eu" ends all sessions and emails the Team Lead the logs made on that device.

## 5. Frontend

| Area | Decision | Why |
| --- | --- | --- |
| Framework | Next.js (App Router, current stable, confirmed in K0), React, TypeScript strict | NortBrand standard; server-first rendering keeps the phone bundle small |
| UI | Tailwind CSS (tokens from Figma Foundations), shadcn/ui as source, Radix primitives, Lucide, Sonner | Matches the design system: 1px borders, small radius, pills, dialogs, sheets |
| Fonts | Inter + Geist Mono, self-hosted via `next/font` | Brief §10; mono for machine IDs, hours, dates |
| Motion | Motion (`motion/react`) for panel, sheet and the "Guardar registo" sequence; CSS for micro-interactions | Brief §13 and Foundations › 06 Motion |
| i18n | next-intl, locale from the profile (cookie), **no locale in the URL** | Internal app, no SEO; one URL per screen is simpler for links in emails and push |
| Forms | React Hook Form + Zod; the log form's schema is built at runtime from the template version's fields | Dynamic fields with per-field errors; the same Zod schemas validate on the server |
| Data | Server Components fetch; Server Actions mutate; no client data-fetching library | Low interactivity outside the log form and panels |
| State | Local + URL state (filters, selected machine/panel in the URL). No global store | Panels must be linkable and survive reloads |
| Command search (⌘K) | shadcn Command (cmdk) | Drawn in the top bar |
| PWA | Serwist (service worker for Next.js), Web App Manifest, IndexedDB queue via `idb` | Install, offline shell, cached guides, offline log queue |
| PDF | `@react-pdf/renderer` in a Node Route Handler | Real files for audits, same typography, no headless browser |

Breakpoints from the design: **390** phone (bottom tab bar), **1024** tablet (rail, right panel as sheet), **1280–1440** desktop (full shell; below 1440 the right panel floats). Nothing may overflow at 390 in either language.

## 6. Backend

**Supabase** (PostgreSQL, Auth, Storage) is selected because InoTooL is relational at its core
(sector → area → machine → plan → task → log), needs row-level permissions by role and
sector, private file storage for guide PDFs, and scheduled jobs, with a small operational
footprint for a two-month build.

| Concern | Decision |
| --- | --- |
| Database | PostgreSQL, all changes as migrations in `supabase/migrations` |
| Security | RLS on every table; helper functions `current_role()`, `has_sector_access(sector)`; writes with rules (logs, corrections, voids, readings, plan changes) go through `security definer` functions that check permissions and rules in one transaction |
| Scheduled jobs | `pg_cron`: recompute due states and enqueue notifications every 15 min; daily overdue sweep at 06:00 Europe/Lisbon (start of the first shift) [A] |
| Notification dispatch | Outbox table in Postgres → a Next.js Route Handler (Node runtime) sends email (Resend) and push (`web-push`, VAPID). Triggered by `pg_net` from `pg_cron` every 5 min and right after an assignment. Signed with a shared secret |
| Storage | Private bucket `guides`, PDF only, ≤ 25 MB, served by short-lived signed URLs; path `guides/{machine_id}/{uuid}.pdf` |
| Realtime | Not used in v1: pages refresh on focus and after mutations. Revisit if the overview needs live updates |
| Edge Functions | Not used in v1 (dispatcher lives in Next.js to share code, templates and i18n) |

## 7. CMS

**Not required.** All content is application data created by the Team Lead (templates,
guides, machines). UI copy lives in the repository's message files (PT, EN).

## 8. Authentication and security

**Sign-in (decided by design and client): company email + work ID, no password or code.**
Supabase Auth has no such method, so it is built as a server-side check that then issues a
normal Supabase session, keeping RLS and `auth.uid()` everywhere:

1. Server Action receives email + work ID (Zod-validated).
2. Rate limit in Postgres: per email and per IP, 5 failures → 5-minute pause (message with the time it lifts).
3. Look up the active profile by normalised email; compare work ID with a constant-time check.
4. On success, the server creates the session through the Supabase Admin API (magic-link token generated and verified server-side, never emailed), and sets the `@supabase/ssr` cookies.
5. Records an `app_session` (device ID, browser, OS, shared/personal, first seen) and, if the device is new for this account (and it isn't the first sign-in ever), enqueues the N-04 email.

| Topic | Decision |
| --- | --- |
| Device recognition | Long-lived random device ID in its own cookie + localStorage, separate from the session (so the 15-min sign-out doesn't make a known device look new) |
| Shared devices | "Manter sessão iniciada" unchecked = shared: 15-min idle sign-out enforced in the client and checked on the server (`app_sessions.last_seen_at`) |
| Personal devices | Session kept with refresh tokens until sign-out, "Não fui eu" or deactivation |
| "Não fui eu" | Signed, single-use link token → global sign-out for that user, sessions marked revoked, Team Lead emailed (N-06) with the logs made in that session (logs store `app_session_id`) |
| Deactivation | Immediate: profile inactive + global sign-out; RLS checks `is_active` |
| Data sensitivity | Internal. Personal data: name, company email, work ID, device/session metadata, push subscriptions. No phone numbers in v1 (WhatsApp moved) |
| GDPR | Privacy page (text from INOVAFIL); data list sent to INOVAFIL; push is opt-in per device |
| Secrets | Server-only env vars (service role, Resend, VAPID private key, dispatcher secret); bundle check in CI fails if the service-role key appears in client output |
| Input | Zod at every boundary: forms, Server Actions, Route Handlers, sync payloads, env vars, template field definitions, file uploads (MIME sniffed, size) |
| Headers | CSP, HSTS, frame-ancestors none, Referrer-Policy; YouTube embeds via `youtube-nocookie.com` only |

**Accepted risk.** Email + work ID is guessable by colleagues. The client accepted this with
the design's mitigations (lockout, neutral errors, 15-min shared sign-out, new-device email,
"Não fui eu", instant deactivation). Logged as ADR-005 with a review after the first month.

## 9. Data model

Single tenant: one company, no tenant column (ADR-002). Times stored as `timestamptz` (UTC);
business timezone **Europe/Lisbon** for day-based due dates and display.

```
profiles            (id = auth.users.id, full_name, email unique ci, work_id_hash, work_id_last4,
                     role: tecnico|team_lead|consulta, locale: pt|en, is_active, first_signed_in_at)
sectors             (id, name unique, position)
working_areas       (id, name, short_code e.g. "F1", position)
sector_access       (profile_id, sector_id) PK both
machine_templates   (id, sector_id, model_name, unique (sector_id, model_name))
template_versions   (id, template_id, version, fields jsonb [Zod-validated], created_at, unique (template_id, version))
plans               (id, template_id, name, interval_days?, interval_hours?, warn_days?, warn_hours?,
                     is_active, CHECK at least one interval)
machines            (id, external_key unique  ← stable ID for a future MQTT topic,
                     name, sector_id, working_area_id, template_id, is_active,
                     unique (working_area_id, name))
guides              (id, machine_id, title, storage_path?, youtube_url?, CHECK one of them, position)
machine_notes       (id, machine_id, author_id, body, remind_at?, created_at)
tasks               (id, machine_id, plan_id, cycle_start_at, cycle_start_hours?, due_at?, due_hours?,
                     warn_at?, warn_hours?, assigned_to?, status: scheduled|due_soon|due|overdue|done|cancelled,
                     done_log_id?, unique open task per (machine_id, plan_id))
maintenance_logs    (id uuid  ← generated on the device = idempotency key,
                     task_id?, machine_id, template_version_id, values jsonb, notes, hours_reading?,
                     recorded_at (device time), received_at, author_id, app_session_id,
                     is_extra (offline conflict), voided_at?, voided_by?, void_reason?)
log_revisions       (id, log_id, previous_values jsonb, previous_notes, reason (required), author_id, created_at)
hour_readings       (id, machine_id, reading numeric, read_at, source: manual|mqtt, recorded_by?, log_id?,
                     external_id unique? (MQTT dedupe), created_at)
app_devices         (id = device ID, profile_id, first_seen_at, user_agent, os, is_shared)
app_sessions        (id, profile_id, device_id, created_at, last_seen_at, revoked_at?, revoked_reason?)
sign_in_attempts    (id, email_normalised, ip_hash, succeeded, created_at)  ← rate limit, purged after 30 days
push_subscriptions  (id, profile_id, device_id, endpoint unique, keys jsonb, created_at, failed_at?)
notification_prefs  (profile_id, email_enabled default true, push_enabled default false)
notifications       (id, event: task_assigned|task_due_soon|task_overdue|new_device|unrecognised_sign_in|log_voided,
                     dedupe_key, recipient_id, channel: email|push, payload jsonb, status: queued|sent|failed,
                     attempts, last_error?, sent_at?, unique (dedupe_key, recipient_id, channel))
```

Key rules in the database:
- **Hours:** readings are append-only; the current value is the latest by `read_at`. A manual reading below the latest earlier reading is rejected; MQTT duplicates are dropped by `external_id`; out-of-order readings recompute deadlines without breaking them. Any new reading triggers recalculation of hour-based tasks on that machine.
- **Scheduling:** completing a task closes it and opens the next cycle from the log's `recorded_at` and hours. Plan changes recalculate open tasks from each machine's last maintenance. Voiding restores the previous cycle.
- **Machine health** = a view: worst state among the machine's open tasks (Em atraso > A vencer > Em dia; no plan = Sem plano).
- **Offline conflict:** if a log targets a task already done, it is stored with `is_extra = true` and surfaces in Team Lead review.
- **Retention:** logs, revisions and readings are kept indefinitely (audit). Sessions and devices kept 12 months [A]; sign-in attempts 30 days.

Indexes on every foreign key, `tasks (status, due_at)`, `tasks (assigned_to, status)`,
`maintenance_logs (machine_id, recorded_at desc)`, `hour_readings (machine_id, read_at desc)`.

## 10. Offline and sync

| Piece | Behaviour |
| --- | --- |
| App shell | Precached by the service worker; opens without signal |
| Read cache | My tasks, their machines, template versions and guide PDFs the técnico opened are cached for offline reading |
| Log queue | Every log (online or offline) goes through one IndexedDB queue → `POST /api/sync/logs` (Route Handler, Zod, idempotent on the log UUID) in recorded order |
| Retry | On app open, on `online`, and every 30 s while items are pending. No reliance on Background Sync (unsupported on iOS) |
| UI | TC-11 "Guardado sem ligação" state; a pending counter until synced; warning if anything is unsynced for > 12 h |
| Storage | Request persistent storage; known risk that iOS may evict data of a home-screen app left unused for weeks (mitigated by syncing on every open) |
| Auth offline | Sign-in needs a connection (Figma error table). An already signed-in personal device can queue logs offline; the queue is sent with the session when back online |

## 11. Notifications

| Event | Email | Push | When |
| --- | --- | --- | --- |
| Tarefa atribuída | Yes | If enabled | On assignment |
| A vencer | Yes | If enabled | Entering the plan's warning window |
| Em atraso | Yes (+ Team Lead copy) | If enabled | Day after due (06:00 sweep) |
| Novo início de sessão | Yes, always | No | First sign-in on a new device |
| Início de sessão não reconhecido | Team Lead | No | After "Não fui eu" |
| Registo anulado | Yes | If enabled | When a Team Lead voids a log (copy: design request R7) |

- One notification service: domain event → outbox row → channel provider (Resend, web push). WhatsApp in phase 2 is a new provider.
- Emails as React Email templates in PT/EN from N-01 / N-04 / N-06.
- Failed delivery shows "Aviso não entregue" on the task (brief §12). Expired push subscriptions are removed.
- Push needs the app installed on iPhone/iPad (iOS 16.4+). The push card is hidden on shared devices.

## 12. Email

| Item | Decision |
| --- | --- |
| Provider | Resend (Free: 3,000/month, 100/day). With about 20 técnicos a busy day can approach 100 (§24); the daily count is watched in monitoring and Pro is reviewed on 15 January |
| Sender | `InoTooL <avisos@inovafil.pt>` [A], reply-to Team Lead mailbox [?] |
| Domain | `inovafil.pt` (or a subdomain such as `mail.inovafil.pt`) with SPF, DKIM, DMARC. **Needs INOVAFIL's DNS** |
| Until DNS | Development and staging send only to the NortBrand test inbox (Resend restriction without a verified domain) |
| Business mailboxes | Not in scope; INOVAFIL's existing email is used for staff addresses |

## 13. Hosting, domain and infrastructure

```
GitHub (private repo, lead's personal account)
   └─ GitHub Actions (PR checks)
Vercel (Next.js, Node runtime)
   ├─ preview deployments per PR → Supabase staging
   └─ production → inotool.inovafil.pt [A]
Supabase
   ├─ staging project   (preview + local seed parity)
   └─ production project (PostgreSQL, Auth, Storage, pg_cron, pg_net)
Resend (email) · Web Push via VAPID (no third party)
```

| Topic | Decision |
| --- | --- |
| Hosting | Vercel: Next.js-native, preview per PR, env management. Cron not used (pg_cron instead) |
| Environments | Local (Supabase CLI + Docker), Preview (Vercel + Supabase staging), Production. Local never uses production secrets |
| Domain | Subdomain of `inovafil.pt` [A], e.g. `inotool.inovafil.pt`. No purchase. DNS owned by INOVAFIL; contact still to be named |
| DNS timing | Lead's call: close to launch. **Latest Monday 11 January 2027**, so real emails and push on the real domain are tested on the floor in week 3 of January |
| TLS | Vercel-managed |

## 14. Performance

- Targets on a mid-range Android over the floor Wi-Fi: My tasks interactive < 2.5 s on first load, < 1 s from the installed app; LCP < 2.5 s; INP < 200 ms.
- Server-rendered lists, small client islands (log form, panels, sheet, command search).
- Guide PDFs streamed via signed URLs and cached after first open.
- Pagination (keyset) on history and logs; overview queries backed by indexes and the health view.

## 15. Accessibility

WCAG 2.2 AA. Health always colour + icon + word. 44 px targets on touch; 16 px inputs on
phones. Focus to first error; errors announced. Dialog focus starts on "Cancelar" (brief §17).
Reduced motion = 150 ms fade. axe in the e2e harness on every page.

## 16. Testing and CI

| Layer | Tool | Covers |
| --- | --- | --- |
| Unit | Vitest | Scheduling and due-state calculation, health, hour-reading rules, template field schemas, permissions helpers, sync queue |
| Database | pgTAP (`supabase test db`) | Every RLS policy per role and sector, write functions (log, correct within 24 h, void, readings, plan change, conflict), cross-role denial |
| E2E | Playwright (Chromium, mobile emulation; WebKit locally) + axe | The 8 flows in §2, one H1, no overflow at 390 in EN/PT, reduced motion |
| Manual | Real devices on the floor, week of 18 January | iPhone + Android phone, section tablet, workshop laptop, offline in a dead spot |

**CI (every PR, private repo):** install, typecheck, lint, format:check, unit, build, bundle
secret check. **Database tests** run when `supabase/**` changes. **E2E** runs on PRs labelled
`e2e` and before each milestone merge. Budget: GitHub Free private (2,000 min/month); the lead
may make the repo public later to save minutes (then: no secrets, no personal data in the repo,
returning to private is a launch checklist item).

## 17. Mobile (phase 2 trigger, not in v1)

Build the Expo app only if, after launch, one of these holds: offline data loss from iOS
storage eviction; push reliability on iPhone too low; MQTT or Bluetooth readings needed on the
device; INOVAFIL asks for store distribution. The monorepo already shares `domain`,
`validation` and `db-types` packages for that move.

## 18. Observability

- Vercel and Supabase logs; Supabase advisors checked each milestone.
- Sentry (Developer, free) for client and server errors, PII scrubbed [A: lead to confirm the account].
- Health checks: dispatcher heartbeat (last successful run) shown to the Team Lead in Settings; failed notifications visible on tasks.
- No product analytics in v1.

## 19. Repository

```
inotool/
├─ apps/web/                 Next.js app (routes, UI, server actions, route handlers, service worker)
├─ packages/domain/          pure TS: scheduling, health, permissions rules, log field schema builder
├─ packages/validation/      Zod schemas shared by client, server and sync
├─ packages/db-types/        generated Supabase types
├─ packages/emails/          React Email templates (PT/EN)
├─ supabase/                 migrations, seed (dev only), tests (pgTAP), config
├─ docs/                     brief, adr/, guides/, tech-debt.md
└─ .claude/skills/           project copy of NortBrand skills
```

pnpm workspaces (no Turborepo until build times justify it). Branches per nb-se 100.1;
`main` protected after the first CI run.

## 20. Dependencies

Core: next, react, typescript, tailwindcss, radix primitives (via shadcn), lucide-react,
motion, sonner, next-intl, zod, react-hook-form, @supabase/supabase-js, @supabase/ssr.
Additional, each justified: `@serwist/next` (service worker; no first-party Next.js offline
support), `idb` (small IndexedDB wrapper for the queue), `web-push` (VAPID push, free),
`resend` + `@react-email/components` (email), `@react-pdf/renderer` (audit PDFs), `cmdk`
(⌘K, via shadcn), Vitest, Playwright, @axe-core/playwright. Not used on purpose: global state
library, client data-fetching library, ORM, date library beyond `Intl` + `date-fns-tz` if
needed for DST [?].

## 21. Architecture decisions (ADRs)

| ADR | Decision |
| --- | --- |
| 001 | One responsive PWA (Next.js) for all devices; native Expo app is phase 2 behind §17 triggers |
| 002 | Single tenant; access by role + sector, enforced by RLS |
| 003 | Supabase (PostgreSQL, Auth, Storage, pg_cron, pg_net); rule-bearing writes via security-definer functions |
| 004 | pnpm monorepo: `apps/web` + shared `domain`, `validation`, `db-types`, `emails` |
| 005 | Sign-in with email + work ID via server-side check issuing a Supabase session; accepted risk and mitigations |
| 006 | Payments: none (internal tool, no money taken) |
| 007 | Notifications: outbox + provider service; email + web push at launch; WhatsApp phase 2 |
| 008 | Offline: service worker + IndexedDB queue, idempotent sync, first-to-server wins, later logs kept as extra |
| 009 | Versioned machine templates; logs bound to the version they were saved with |
| 010 | Operating hours as append-only readings with a source (manual/MQTT) |
| 011 | Hosting on Vercel + Supabase; free tiers until the review date in §22 |
| 012 | i18n with next-intl, locale from the profile, no locale in URLs |
| 013 | Audit PDFs with @react-pdf/renderer |

## 22. Ownership, service plans and costs

**Ownership (lead's decision):** NortBrand holds every account during the build and
**transfers them to INOVAFIL at handoff**. NortBrand has no GitHub organization, so the
repository is created under the lead's personal GitHub account and transferred to an
INOVAFIL organization (or a NortBrand organization, if one is created) at handoff; an ownership register (`docs/ownership.md`) lists
account, owner, billing, renewal and access. Transfer steps are part of the go-live guide.

| Service | Plan now | Risk | Review by |
| --- | --- | --- | --- |
| Vercel | Hobby (free) | Hobby is for non-commercial use; production for a client should be Pro (per member, monthly) | **Fri 15 January 2027** |
| Supabase | Free (2 projects: staging, production) | Free projects pause after a period of inactivity and have no daily backups; a 24/7 factory log needs both | **Fri 15 January 2027** |
| Resend | Free (3,000/month, 100/day) | Daily cap on a peak day | Monthly after launch |
| GitHub | Free, private repo on the lead's personal account (2,000 Actions min/month) | CI minutes; the repo depends on one person's account | When usage passes 70 %; transfer at handoff |
| Sentry | Developer (free) | Event quota | After launch |
| Domain | INOVAFIL's existing `inovafil.pt` | DNS contact not yet named | 11 January 2027 (DNS live) |

Recommendation recorded: upgrade Vercel and Supabase production to paid plans before launch;
prices confirmed from the providers' pricing pages at the 15 January review and sent to INOVAFIL.

## 23. Maintenance

[?] Who maintains InoTooL after launch (bug fixes, dependency and security updates,
monitoring, new templates support) is not agreed yet. Proposal: 2 weeks of launch support
included, then a monthly NortBrand maintenance plan. To agree before the go-live review.

## 24. Risks

| Risk | Impact | Response |
| --- | --- | --- |
| Schedule: 44 screens + offline + scheduling engine in ~7 working weeks with the holidays | Launch slips | Vertical slices, cut line in §2, weekly milestone check |
| DNS late | Real email untestable; push on the final domain untested | Latest 11 January; fallback launch on a Vercel URL with email from a NortBrand domain |
| Free tiers in production | Paused DB, no backups, ToS | Review 15 January; recommendation to upgrade |
| Real templates, fields and intervals unknown | Engine built against guesses; empty app at launch | Team Lead enters real templates in staging from 11 January; INOVAFIL supplies paper-log examples per model in December |
| iOS storage eviction / push only when installed | Lost offline logs, missed push | Sync on every open, unsynced warning, email always on, install prompt (design R1) |
| One Wi-Fi network on the floor | Frequent offline use, slow guide videos | Offline queue, cached PDFs, video marked as needing connection |
| Guessable sign-in | Misuse of an account | Accepted risk with mitigations (ADR-005), review after first month |
| Design gaps (requests R1–R8) | UI invented or blocked | Design request doc with dates; nearest pattern + tech-debt entry if late |
| Email volume near Resend Free's daily cap (about 20 técnicos, confirmed 5 Dec 2026) | Busy days could exceed 100 emails/day: each task can send up to 3 (assigned, due soon, overdue) plus a Team Lead copy when overdue | Daily count shown in monitoring from M4; outbox retries the next day rather than dropping; recommend Resend Pro at the 15 January plan review if the real plans produce more than about 60 emails on a typical day |
| Repository on one person's GitHub account | Access lost if that account is unavailable; harder handoff | Add a second admin collaborator; transfer the repo at handoff (GitHub keeps redirects and issues) |

## 25. Open questions

| # | Question | Needed by | Owner |
| --- | --- | --- | --- |
| Q1 | DNS contact at INOVAFIL and the exact subdomain | 4 Jan | Lead → INOVAFIL |
| Q2 | Approximate number of accounts per role. **Answered 5 Dec 2026: about 20 técnicos.** Team Leads and Consulta accounts still to confirm | 11 Dec | INOVAFIL |
| Q3 | Can técnicos add notes/reminders on machines (beyond log notes)? Standalone hours readings: who? | 14 Dec | INOVAFIL |
| Q4 | Real templates: paper-log examples and intervals per model | 18 Dec | INOVAFIL |
| Q5 | Privacy text | 8 Jan | INOVAFIL |
| Q6 | Sender address and reply-to | 4 Jan | INOVAFIL |
| Q7 | Sentry account (free) yes/no | 3 Dec | Lead |
| Q8 | Maintenance after launch | 15 Jan | Lead ↔ INOVAFIL |
| Q9 | Device mix: iPhone/Android share, tablet model per section (assumed: mixed, recent OS) | 11 Dec | INOVAFIL |

**Still open in M2** (needed before the screens that use them):

- **Q2 (rest):** how many Team Leads and Consulta accounts. Seeds and tests assume 1–2 Team Leads and 1–3 Consulta.
- **Q3:** decides the two [A] rows in §3 (técnico notes and reminders on machines; standalone hours readings). M2 builds the access rules for profiles and sectors only, so the answer is needed by 14 Dec, before M3's machine policies.
- **Q9:** device mix and tablet model per section, for the floor test plan (M6) and the iOS push and storage notes. Needed by 11 Dec.

## 26. Milestone plan

Week 1 starts Thursday 3 December 2026. Reduced work 21 December – 1 January; no
production deploys in that window.

| Milestone | Dates | Scope | Exit criteria |
| --- | --- | --- | --- |
| **M1 Foundation** | 3 – 11 Dec | Monorepo, tooling, CI, tokens + fonts, base components, app shell (rail, sidebar, panel, tab bar), i18n PT/EN, PWA manifest + service worker shell, Supabase local + staging, test harness (axe, overflow, one H1, reduced motion), release guard, ADRs | Shell renders at 390/1024/1440 in PT/EN; CI green; preview deploy works |
| **M2 Access and team** | 9 – 18 Dec | Schema: profiles, sectors, areas, sector access, devices, sessions, attempts; RLS + pgTAP; sign-in (AC-01..04, errors, lockout); first access AC-05/06; profile TC-13; shared-device timeout; Team TL-03, TL-13; new-device email + "Não fui eu" (N-04..06) | A Team Lead adds a técnico who signs in on a phone; RLS tests pass per role |
| **M3 Floor model** | 14 Dec – 8 Jan | Sectors and areas TL-08/09; templates, versioned fields, plans TL-05/06/11/12; machines TL-07; guides TL-10 + storage; scheduling engine, due states, health; hour readings | Team Lead builds a template and adds machines; tasks and health compute correctly (unit + pgTAP) |
| **M4 Worker flow** | 4 – 15 Jan | My tasks TC-02/07/08/09/10; task, guide TC-03/04; log form TC-05/06; hours TC-12; correct TC-14; offline queue TC-11 + conflict rule; install prompt; notification service + email N-01, push | A técnico logs a task end to end on a phone, online and offline; assignment email arrives |
| **M5 Team Lead and Consulta** | 11 – 22 Jan | Overview TL-01/02; assign TL-04; reminders and notes; review, correct, void TL-14/15/16; Consulta CO-01/02; PDF export; due-soon/overdue sweeps | The three demo moments from the design brief work with real templates in staging |
| **M6 Launch** | 18 – 29 Jan | DNS + Resend domain (by 11 Jan), plan review (15 Jan), floor test on real devices (18–22 Jan), accessibility and performance audit, go-live runbook, production data entry with the Team Lead, account transfer plan, `main` freeze on launch morning | Production checklist (nb dev §104) complete; launch Fri 29 Jan |

## 27. Definition of Ready — status

| Item | Status |
| --- | --- |
| Business, product, users, roles, workflows, MVP | Done |
| Design direction, IA, handoff | Done (v1.3), with requests R1–R8 dated |
| Data, backend, CMS, auth, authorisation, security | Done (this brief) |
| Integrations, email, payments (none) | Done; email domain pending DNS |
| Hosting, infra, environments | Done; free tiers with 15 Jan review |
| Performance, testing, observability | Done; Sentry to confirm |
| Ownership, costs | Done (NortBrand-held, transfer at handoff) |
| Maintenance | **Open (Q8)** — not blocking the start |
| Stage 00 checks | Date checked against today; domain is INOVAFIL's (no registry purchase); accounts from scratch; paid services listed |
| Translation and image plans | In design requests (copy final 18 Dec; EN batches 18 Dec, 13 Jan; placeholder image) |
| `CLAUDE.md` | Produced from the template with this brief |

**Ready for Development: brief approved by the lead on 28 November 2026.**
