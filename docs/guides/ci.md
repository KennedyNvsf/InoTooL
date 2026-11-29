# CI

Workflow: `.github/workflows/ci.yml`. It runs on every pull request and on pushes to `main`.

## Jobs

| Job          | When                                                 | Steps                                                                                                         |
| ------------ | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| **checks**   | Always                                               | install (frozen lockfile) → `typecheck` → `lint` → `format:check` → `test` → `build` → `check:bundle-secrets` |
| **e2e**      | PRs labelled `e2e`, and before each milestone closes | Reuses the build from **checks**, installs Chromium, runs Playwright at 1440, 1024 and 390                    |
| **database** | Only when `supabase/**` changed                      | Starts local Supabase in the runner (without Studio and the other optional services) → `pnpm db:test` (pgTAP) |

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
Adding the label starts a new run (the workflow listens for `labeled`). Re-running an old run
does not pick up a label added later, because a re-run replays the original event.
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
