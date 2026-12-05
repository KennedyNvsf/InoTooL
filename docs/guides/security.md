# Security headers and CSP

What the browser is told to allow, and why (brief §8, ticket #30). The rest of the security
model (sign-in, sessions, RLS) is in `auth.md`, `team.md` and `database.md`.

## Content-Security-Policy

Set per request in `proxy.ts` with a fresh nonce (`lib/security/csp.ts`). Next.js reads the nonce
from the request's CSP header and adds it to its own scripts; every HTML page is rendered per
request, so each page gets one. The same policy goes back on the response, including redirects.

| Directive                    | Value                               | Why                                                                                     |
| ---------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------- |
| `script-src`                 | `'self' 'nonce-…' 'strict-dynamic'` | Only scripts carrying this request's nonce, and what they load. No `eval` in production |
| `style-src`                  | `'self' 'unsafe-inline'`            | Motion, Radix and Sonner set inline styles at runtime (TD-022). Styles can't run code   |
| `connect-src`                | `'self'` + the Supabase project URL | Auth refresh and data calls from the browser                                            |
| `img-src`                    | `'self' blob: data:`                | App images and generated icons                                                          |
| `font-src`                   | `'self'`                            | next/font serves Inter, Lato and Geist Mono from the app                                |
| `frame-src`                  | `https://www.youtube-nocookie.com`  | Guide videos, privacy-enhanced (M3)                                                     |
| `worker-src`, `manifest-src` | `'self'`                            | The service worker (`/serwist/sw.js`) and the manifest                                  |
| `object-src`                 | `'none'`                            | No plugins                                                                              |
| `base-uri`, `form-action`    | `'self'`                            | No foreign `<base>` or form targets                                                     |
| `frame-ancestors`            | `'none'`                            | Nobody can frame InoTooL (clickjacking)                                                 |
| `upgrade-insecure-requests`  | over HTTPS only                     | Off on the local e2e server (plain HTTP)                                                |

In development React needs `'unsafe-eval'` for its debugging stacks; it's added only when
`NODE_ENV=development`. Sentry's EU ingest host joins `connect-src` with #11.

### Report-only, then enforced

`CSP_MODE` decides the header (`lib/env/schema.ts`):

- **Vercel previews:** report-only by default (`Content-Security-Policy-Report-Only`): the browser
  logs violations and blocks nothing. Once previews show no violations for a few days, set
  `CSP_MODE=enforce` in Vercel Preview (TD-022).
- **Production, local and e2e:** enforced (`Content-Security-Policy`).

### Checked on every screen

The e2e harness (`harness.spec.ts`) fails a screen on any CSP violation: it listens for
`securitypolicyviolation` events and the browser's console reports while each screen loads, in
every language and at every size. The rest of the e2e suite (sign-in, service worker, shell,
«Não fui eu», team) runs under the enforced policy.

## Other headers (`next.config.ts`)

| Header                       | Value                                                       |
| ---------------------------- | ----------------------------------------------------------- |
| `Strict-Transport-Security`  | 2 years, subdomains, preload                                |
| `X-Content-Type-Options`     | `nosniff`                                                   |
| `Referrer-Policy`            | `strict-origin-when-cross-origin`; `/nao-fui-eu` sends none |
| `X-Frame-Options`            | `DENY` (legacy browsers; CSP `frame-ancestors` for modern)  |
| `Permissions-Policy`         | no camera, microphone, geolocation, payment or USB          |
| `Cross-Origin-Opener-Policy` | `same-origin`                                               |

Change a header here and in this table together.
