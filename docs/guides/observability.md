# Observability: Sentry error tracking

Client and server errors go to Sentry, with personal data removed (brief §18, ticket #11). Sentry
is optional: with no DSN the SDK stays off, so local development and CI run without it.

## Account

- Sentry **Developer (free)** plan, **EU data region** (`de.sentry.io`), under the InoTooL Gmail
  (held by NortBrand during the build, transferred at handoff, `docs/ownership.md`).
- One project, `inotool-web`. Environments come from Vercel: `preview`, `production`
  (`development` locally).
- Errors only: no tracing, no Session Replay, no feedback widget, so the free monthly error
  quota lasts. Reviewed on 15 January 2027 (CLAUDE.md, Service plans).

## How it's wired

| File                                               | Does                                                                                                              |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `instrumentation-client.ts`                        | Browser init                                                                                                      |
| `instrumentation.ts`                               | Env validation, then Node or Edge init; `onRequestError` reports Server Component, Route Handler and proxy errors |
| `sentry.server.config.ts`, `sentry.edge.config.ts` | Node and Edge init                                                                                                |
| `lib/observability/sentry-options.ts`              | Shared settings: DSN, environment, errors only, nothing personal collected, scrubbing                             |
| `lib/observability/scrub.ts`                       | Removes personal data from every event and breadcrumb                                                             |
| `app/global-error.tsx`                             | Last-resort error page (PT and EN); reports the error                                                             |
| `features/shell/sentry-user.tsx`                   | Names the signed-in person by profile UUID only                                                                   |
| `next.config.ts` (`withSentryConfig`)              | Uploads source maps from the Vercel build, then deletes the client maps                                           |

## Privacy

Three layers:

1. **Collect nothing personal** (`dataCollection`): no user info, cookies, headers, request
   bodies, query strings or local variables. People are identified by profile UUID only.
2. **Scrub what's left** (`scrub.ts`, unit-tested): email addresses anywhere in text; the
   «Não fui eu» token and other credential query values (`token`, `code`, `email`, `work_id`…)
   in URLs and query strings; values under sensitive keys (email, work ID, password, token,
   secret, cookie, authorization, session); request cookies, bodies and auth headers; any user
   field but the id. No IP address is kept.

3. **Sentry's own server-side settings** (Organization → Security & Privacy): _Require Data
   Scrubber_, _Require Using Default Scrubbers_ and _Prevent Storing of IP Addresses_ are on, so
   Sentry also scrubs on its side and doesn't store the IP or derive a location from it.
   _Allow Shared Issues_ is off, so nobody can make a public link to an error's details.

## Known noise on previews

Vercel previews are behind Vercel's login, so `/serwist/sw.js` answers with a redirect and the
service worker can't register there (`SecurityError: … behind a redirect`). It doesn't happen in
production; mark that issue «Ignore» in Sentry if it gets noisy.

## CSP

The browser sends reports to the DSN's ingest host, which `proxy.ts` adds to `connect-src` only
when a DSN is set (`lib/security/csp.ts`, docs/guides/security.md).

## Environment

| Variable                       | Where                        | Notes                                                                                                          |
| ------------------------------ | ---------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SENTRY_DSN`       | Vercel (Preview, Production) | Public by design; turns Sentry on                                                                              |
| `SENTRY_AUTH_TOKEN`            | Vercel, Sensitive            | Build-time only: source map upload. Never `NEXT_PUBLIC_`; the bundle secret check looks for its name and value |
| `SENTRY_ORG`, `SENTRY_PROJECT` | Vercel                       | Slugs for the upload                                                                                           |

## Checking it

On a preview with the DSN set:

- **Server:** signed in as a Team Lead, open `/api/sentry-check`. It throws on purpose (anyone
  else gets a 404), and `onRequestError` reports it.
- **Browser:** on any page, run `setTimeout(() => { throw new Error('Sentry browser check') })`
  in the console; Sentry's global error handler reports it.

Both appear under `preview` with a readable stack trace (source maps) and no email, work ID or
IP address on the event.
