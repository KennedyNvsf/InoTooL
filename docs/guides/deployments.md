# Deployments

Hosting is Vercel (ADR-011), project **`inotool`** in the **NortBrand** team (Pro plan).
Set up on 29 Nov 2026 (ticket #2).

## How a change reaches a URL

| Git event           | Vercel environment | URL                                                                                                      | Who can open it                                       |
| ------------------- | ------------------ | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Push to a PR branch | Preview            | A unique URL per commit, plus `inotool-git-<branch>-nort-brand.vercel.app`; Vercel comments it on the PR | NortBrand team members signed in to Vercel            |
| Merge to `main`     | Preview            | **`inotool-git-main-nort-brand.vercel.app`** (fixed)                                                     | Team members, and INOVAFIL through the shareable link |
| Push to `release`   | Production         | None: the build is skipped until M6                                                                      | —                                                     |

`main` is a **preview** branch on purpose. The production branch is `release`, which exists
only so Vercel has something to track. It is protected like `main` and nobody pushes to it
until M6.

## Production stays off until M6

Two separate locks, so changing one setting by mistake doesn't open production:

1. **Vercel setting:** Settings › Environments › Production › Branch Tracking = `release`.
2. **Repository guard:** `apps/web/vercel.json` has an `ignoreCommand` that skips every build
   whose `VERCEL_ENV` is `production`. The build log then says "Production deploys are off
   until M6".

No production deploys from 21 December to 1 January in any case (CLAUDE.md). The M6 go-live
ticket removes the guard, sets production env values and points the domain.

## Who can see a preview

- **Deployment Protection** is Vercel Authentication, Standard Protection: every preview needs a
  Vercel login with access to the NortBrand team.
- **INOVAFIL** use the project's **shareable link**, which opens
  `inotool-git-main-nort-brand.vercel.app` without a Vercel account. It always shows the latest
  `main`. The link is kept in the password manager and sent to the client by the lead, never
  posted in GitHub (the repository is public). To revoke it: Vercel › project › Settings ›
  Deployment Protection › Shareable Links.

## Keeping one current link

Vercel keeps a branch's last preview online after the branch is deleted, at
`inotool-git-<branch>-nort-brand.vercel.app`. Those links show old code: on 11 Dec 2026 the
`infra/11-sentry` link (6 Dec, before Setores existed) was mistaken for the current app, and 37
such links were removed (#75).

- **The current app is always `inotool-git-main-nort-brand.vercel.app`.** Share only that link.
- **After each merge,** remove the merged branch's link (the deployment stays in Vercel's
  history; only the alias goes):

  ```bash
  vercel alias ls --scope nort-brand --limit 100 | grep inotool-git-   # links still up
  vercel alias rm inotool-git-<branch>-nort-brand.vercel.app --yes --scope nort-brand
  ```

  Never remove `inotool-git-main-…`.

- **A merge with migrations** runs new code on the `main` preview against staging, which only
  gets the migrations through the approved push (`docs/guides/environments.md` › Migrations).
  Until then, screens that use the new schema fail on the preview. Check after such a merge:

  ```bash
  pnpm exec supabase migration list --remote   # every local migration should have a remote time
  ```

## Environment variables

Set with the Vercel CLI or dashboard, per environment. Names and rules: CLAUDE.md
"Environment variables" and `apps/web/lib/env/`.

- **Preview:** the Supabase values point at staging (`docs/guides/environments.md`). The
  values for services not set up yet (Resend, VAPID, Sentry) are placeholders that pass
  validation. `NEXT_PUBLIC_APP_URL` is the fixed `main` address.
- **Production:** nothing is set until M6.
- Server-only values (`SUPABASE_SECRET_KEY`, `RESEND_API_KEY`, …) are **encrypted** and never
  prefixed with `NEXT_PUBLIC_`. Only the four `NEXT_PUBLIC_` names are plain.

To check from the terminal (after `vercel login`):

```bash
vercel --scope nort-brand env ls
```

## Build

- **Root directory** `apps/web`; framework preset Next.js; install and build commands are the
  defaults (Vercel detects pnpm 12.23.0 from `packageManager` and installs the whole workspace).
- **Node:** 26.x, from `engines` (TD-010 resolved: Node 26 LTS is generally available on Vercel and is
  the default for new projects). Vercel applies 26.x minor and patch updates on its own, so a preview can run a
  newer 26.x than `.nvmrc`. Functions use HTTP/2.
- Vercel builds independently of GitHub Actions. A preview can exist for a commit whose CI is
  red; the merge rule still follows CI (`docs/guides/ci.md`).

## Extending

- **New env variable:** add it to `lib/env/schema.ts`, `.env.example` and CLAUDE.md, then to
  Vercel for each environment that needs it.
- **Another long-lived preview** (for example a demo branch): push the branch; Vercel gives it
  `inotool-git-<branch>-nort-brand.vercel.app`. The shareable link covers only the address it
  was created for.
