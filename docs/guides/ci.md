# CI

Workflow: `.github/workflows/ci.yml`. It runs on every pull request and on pushes to `main`.

## Jobs

| Job                                | When                                                          | Steps                                                                                                         |
| ---------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| **checks**                         | Always                                                        | install (frozen lockfile) → `typecheck` → `lint` → `format:check` → `test` → `build` → `check:bundle-secrets` |
| **release-guard**                  | Always; informational until M6                                | install → `check:release` (no build needed)                                                                   |
| **e2e**                            | Pushes to a PR labelled `e2e`                                 | Reuses the build from **checks**, installs Chromium, runs Playwright at 1440, 1024 and 390                    |
| **E2E on label** (`e2e-label.yml`) | When the `e2e` label is added (including a PR opened with it) | Builds, installs Chromium, runs Playwright at 1440, 1024 and 390                                              |
| **database**                       | Only when `supabase/**` changed                               | Starts local Supabase in the runner (without Studio and the other optional services) → `pnpm db:test` (pgTAP) |

WebKit (the iPhone project) runs locally only: `pnpm test:e2e` includes it outside CI.

## Bundle secret check

`scripts/check-bundle-secrets.mjs` scans `apps/web/.next/static` and `apps/web/public` after the
build. It fails when it finds:

- the name of any server-only variable (`SUPABASE_SECRET_KEY`, `RESEND_API_KEY`, …), which means
  server code was bundled for the browser;
- a Supabase secret key (`sb_secret_…`) or a legacy service-role JWT;
- the actual `SUPABASE_SECRET_KEY` value, when the runner has it.

A first line of defence also runs at build time: `lib/env/server.ts` imports `server-only`, so
importing it from a Client Component fails the build.

## Release guard

`pnpm check:release` (`scripts/check-release.ts`) is the strict pre-launch guard. Node runs the
TypeScript file directly. The rules are pure functions in `scripts/release-guard/rules.ts`,
each with a failing and a passing fixture in `rules.test.ts` (part of `pnpm test`).

| Rule               | Fails on                                                                                                                      | Where                                       |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `messages-parity`  | A key missing in PT or EN                                                                                                     | `apps/web/messages/*.json`                  |
| `messages-empty`   | An empty or blank message                                                                                                     | messages                                    |
| `messages-pseudo`  | Pseudo-locale padding (`~~`) copied into a message                                                                            | messages                                    |
| `placeholder-text` | "lorem ipsum", "TBD", "xxx"                                                                                                   | messages and UI source                      |
| `code-markers`     | `TODO`, `FIXME`, `XXX` (uppercase)                                                                                            | all source in `apps/`, `packages/`          |
| `spacing-scale`    | Padding, margin, gap, space or inset steps off the Figma scale and not a documented drawn value                               | UI source (`app`, `components`, `features`) |
| `removed-utility`  | Tailwind defaults that `globals.css` clears (`text-sm`, `rounded-xl`, `shadow-lg`, `bg-blue-500`, `ease-in`): they do nothing | UI source                                   |

Each finding prints `file:line  [rule]  message`:

```
apps/web/features/demo.tsx:1  [code-markers]  "TODO" left in the code: finish it, or log it in docs/tech-debt.md.
apps/web/features/demo.tsx:2  [removed-utility]  "text-sm" is a removed Tailwind default and does nothing; use the Figma token.
```

- **Spacing exceptions** are the values Figma draws off the scale (TD-009): 10, 14, 28, 36 and
  44 px, each with its node in `DRAWN_SPACING`. A new one fails until it is confirmed in Figma
  and added there and to `docs/guides/design-tokens.md`. Arbitrary values (`p-[3px]`) are not
  checked: they are visible on purpose and documented where used.
- **Untranslated keys** fail through `messages-parity`; the EN batches (18 Dec, 13 Jan) must
  leave no gap. The pseudo-locale itself only exists in the e2e run (`E2E_MODE`), so its marker
  should never appear in a message file.
- **Status:** the job runs on every PR but is informational (`continue-on-error`) until the
  launch freeze in M6. Then remove that line and add "Release guard" to the required checks on
  `main` and `release`.

## E2E with local Supabase

Both e2e jobs start local Supabase (without Studio and the other optional services), so tests
can sign in with the development seed. `scripts/supabase-local-env.mjs` reads `supabase status`
and appends `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
`SUPABASE_SECRET_KEY` and `E2E_SUPABASE=1` to `$GITHUB_ENV`. Those are the local stack's
well-known development keys, not secrets. Supabase is stopped afterwards, even on failure.

Both e2e jobs time out after 35 minutes (raised in #98: the full run took about 22 minutes at
the end of M4, against the earlier 20 and 25).

## E2E environment

The server validates its environment at startup. Playwright's `webServer` supplies obviously
fake values (`sb_publishable_e2e_placeholder`, …) for any variable that is not set, so e2e needs
no real services yet. Once tests sign in (M2), the e2e job will start local Supabase and use its
keys instead.

## Branch protection and merging

Set on GitHub on 28 Nov 2026 (ticket #1). Settings › Branches › `main`:

| Rule                    | Value                                                                     | Why                                                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Pull request required   | Yes, 0 approvals                                                          | Nothing reaches `main` without a PR; the lead approves in the conversation (nb-se 100.1), and GitHub can't count a solo author's own approval |
| Required status check   | `Typecheck, lint, format, unit, build, bundle secrets`, branch up to date | A red or missing **checks** job blocks the merge                                                                                              |
| Linear history          | Yes                                                                       | Squash merges only                                                                                                                            |
| Conversation resolution | Required                                                                  | Review comments must be resolved before merging                                                                                               |
| Force pushes, deletion  | Blocked                                                                   | `main` history is the audit trail                                                                                                             |
| Enforce for admins      | No                                                                        | The lead can recover if Actions is unavailable; this is never used to skip a red check                                                        |

Repository › General: squash merging only (commit title = PR title, message = PR body), merge
commits and rebase merging disabled, and head branches deleted automatically after merge.

**e2e** and **database** are not required checks, because they skip on most PRs. A PR that
changes screens or flows carries the `e2e` label, and its e2e run must be green before merge.
Adding the label runs **E2E on label** (`e2e-label.yml`); after that, every push to the PR runs
the e2e job in `ci.yml`. `ci.yml` itself doesn't listen for `labeled`: a PR opened with labels
fires `opened` and `labeled` together, and two runs would start, one cancelled. The label
workflow's job has a different name from every `ci.yml` job, so a skipped label run can never
count as the required check (GitHub treats a skipped required check as passed). Re-running an
old run doesn't pick up a label added later, because a re-run replays the original event.

All jobs share `.github/actions/setup` (pnpm, Node from `.nvmrc`, frozen install).
The same applies to the database job on PRs that touch `supabase/**`.

To check the rules from the terminal:

```bash
gh api repos/KennedyNvsf/InoTooL/branches/main/protection --jq '{checks: .required_status_checks.contexts, pr: (.required_pull_request_reviews != null), linear: .required_linear_history.enabled}'
```

## Budget

GitHub Free for a private repository gives 2,000 Actions minutes a month. The paths filter
skips the database job, and the e2e label keeps Playwright off ordinary PRs. Review when usage
passes 70 %.

## Running the same checks locally

```bash
pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm build && pnpm check:bundle-secrets
pnpm test:e2e     # needs a build; installs nothing, so run `pnpm --filter @inotool/web exec playwright install` once
pnpm db:test      # needs `pnpm db:start`
```
