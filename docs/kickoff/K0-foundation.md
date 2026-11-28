# K0 — Foundation (paste into Claude Code, first session)

Before pasting: `git --version`, `node -v`, `pnpm -v`, `gh auth status` and
`docker --version` work in the VS Code terminal; the Supabase CLI is available
(`pnpm dlx supabase --version`); the Figma MCP is signed in (`/mcp`); VS Code was restarted
after `.claude/skills/` appeared. Create the empty private GitHub repo `inotool` under your
personal GitHub account (no README, licence or .gitignore) and have its URL ready.

```
Read CLAUDE.md in full, then docs/technical-architecture-brief.md, then the Figma handoff
page 06 — Handoff (file YU4eWtBYunGGq7Q7LrWKIK, frame 180:800) and 01 — Foundations (11:3),
including Motion (74:2), and 03 — Patterns (45:1625).

This session is milestone M1 Foundation (3–11 December 2026). Before writing anything:
1. Summarize CLAUDE.md, the brief and the handoff in 10 lines or fewer.
2. List the exact versions you plan to install (Node Active LTS, pnpm, Next.js, React,
   TypeScript, Tailwind, next-intl, Serwist, Supabase CLI and libraries, Vitest, Playwright)
   and confirm each is the current stable release.
3. Read the framework docs for those versions (Next.js AGENTS.md and
   node_modules/next/dist/docs/ once installed; Tailwind; Serwist; next-intl; @supabase/ssr)
   and name any breaking changes or mismatches with CLAUDE.md (e.g. service worker support in
   the current Next.js bundler, next-intl without locale routing).
4. Extract the Figma variables (colour incl. the health palette, spacing, radius, type
   styles, motion durations and easings) and show me the token mapping you will use for CSS
   variables and the Tailwind theme. Flag any value used in screens that is not a variable.
5. Wait for my "go".

After "go", the initial scaffold is the bootstrap exception (nb-se 100.1): commit locally,
push as the baseline once I give you the remote. Then everything is a ticket.

Bootstrap scope:
- pnpm workspace per CLAUDE.md "Repository layout": apps/web (Next.js App Router, strict
  TypeScript), packages/domain, packages/validation, packages/db-types, packages/emails.
  Pin Node (.nvmrc + engines) and pnpm (packageManager).
- Tooling: Prettier, strict ESLint, typecheck across the workspace, Vitest, Playwright set up
  (Chromium + mobile emulation in CI, WebKit local), pre-commit hook (lint-staged).
- Validated environment module (Zod; public vs server-only per CLAUDE.md) and .env.example
  with no values. .gitignore covers .env*, .next, node_modules, supabase/.temp.
- Design tokens from Figma into CSS variables and the Tailwind theme; Inter and Geist Mono
  self-hosted with next/font. shadcn/ui initialised against our tokens (not its defaults).
- next-intl with PT (default) and EN, locale from a profile cookie, no locale in URLs;
  messages/pt.json and messages/en.json.
- supabase/ initialised (config, empty migrations, seed.sql marked development-only, tests/
  with pgTAP enabled). No remote project is created without my approval.
- docs/: keep the existing files; write docs/adr/001…013 from brief §21; README with setup and
  commands.
- CI workflow for PRs: install, typecheck, lint, format:check, unit, build, and a check that
  SUPABASE_SERVICE_ROLE_KEY never appears in client output. Database tests job runs only when
  supabase/** changes.

After the baseline push:
- Create a GitHub label for every tag in nb-se 100.1 and the milestones M1–M6 with the due
  dates in CLAUDE.md.
- Propose the M1 ticket list (scope, out of scope, acceptance criteria, Figma node). It must
  include, early: the app shell (top bar, icon rail, sidebar tree, right panel, tablet sheet,
  phone tab bar) from 04 — Templates; base components from 02 — Components; the shared
  e2e/accessibility harness (axe, one H1, no overflow at 390 in PT and EN, reduced motion);
  the PWA manifest and service-worker shell with an offline page; the release guard
  (pseudo-localised or missing keys, placeholder text, TODO markers fail it); Supabase local
  plus a staging project proposal (needs my approval); the Vercel preview setup.
- Wait for approval before creating issues.

Finish with real output of typecheck, lint, test and build, and a short report: done,
deviations from CLAUDE.md and why, and what M2 needs from me.
```
