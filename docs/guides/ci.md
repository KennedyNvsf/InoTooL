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
