# PWA: install and offline

InoTooL is one installable web app for the workshop laptop, section tablets and phones
(ADR-001), and it has to open without a signal (ADR-008). Ticket #9 adds the manifest, the
service worker and the offline page. The offline log queue, the install prompt, push and
cached guide PDFs come in M4.

## Pieces

| Piece         | File                                                      | What it does                                                                |
| ------------- | --------------------------------------------------------- | --------------------------------------------------------------------------- |
| Manifest      | `app/manifest.ts` → `/manifest.webmanifest`               | Name, standalone display, start URL `/my-tasks`, white token colours, icons |
| Icons         | `app/icons/[size]/route.tsx`, `features/pwa/app-icon.tsx` | PNGs (192, 512, 512 maskable, 180 for iOS) rendered at build time           |
| Worker source | `service-worker/sw.ts`                                    | Precache, runtime cache rules, offline fallback                             |
| Worker route  | `app/serwist/[path]/route.ts`                             | Bundles the worker with esbuild at build time; serves `/serwist/sw.js`      |
| Registration  | `SerwistProvider` in `app/layout.tsx`                     | Registers the worker with scope `/`; off in `next dev`                      |
| Cache rules   | `features/pwa/cache-rules.ts`                             | What may be cached (unit-tested)                                            |
| Offline page  | `app/offline/page.tsx`                                    | «Sem ligação» with «Tentar de novo»                                         |
| Language sync | `features/pwa/offline-cache-sync.tsx`                     | Re-caches the offline page when the language changes                        |

Serwist for Turbopack (`@serwist/turbopack`, ADR-008 amendment) is used because Next.js 16
builds with Turbopack and `@serwist/next` needs webpack. The worker route is `force-static`:
esbuild runs once during `next build` (native esbuild everywhere, `useNativeEsbuild: true`;
on Linux Serwist would otherwise look for `esbuild-wasm`).

## What is cached, and what never is

Workshop laptops and section tablets are **shared**. A page cached for one person must never
be shown to the next (CLAUDE.md, Rendering), so the worker caches only files that are the same
for everyone:

| Request                              | Rule (`cacheRuleFor`) | Strategy                                          |
| ------------------------------------ | --------------------- | ------------------------------------------------- |
| Build JS and CSS (`/_next/static/…`) | `static`              | Precached at install; cache first afterwards      |
| Fonts, images, app icons             | `media`               | Stale-while-revalidate, 80 entries, 30 days       |
| Pages, RSC payloads, `/api/…`        | `none`                | Network only                                      |
| `/serwist/…`, `/offline`             | `none`                | Network only (the offline page has its own cache) |

A page request that fails while offline gets the offline page (`setCatchHandler`). This is
why Serwist's `defaultCache` is not used: it caches pages.

## The offline page and the language

The offline page is rendered by the server, so it is in the language of the locale cookie
(ADR-012). It lives in its own cache, `inotool-offline`:

1. **Install:** the worker fetches `/offline` with the cookie of that moment.
2. **Language change:** on every page load `OfflineCacheSync` compares the current locale with
   the one it last cached (`localStorage`, `inotool-offline-locale`). If they differ, it fetches
   `/offline` again into the same cache. Offline and failing? It tries again next load.

## Updates

- The worker is served with `Cache-Control: no-cache, no-store, must-revalidate`
  (`next.config.ts`), so the browser checks for a new one at every visit.
- A new build changes the precache manifest, so the worker file changes; it installs,
  **skips waiting and claims open pages** at once. Stale precache entries are removed.
  Nobody has to clear a cache. Hashed build files never collide.
- The revision for extra precache entries is the commit (`VERCEL_GIT_COMMIT_SHA`, else
  `git rev-parse HEAD`, else a random id).

## Testing

- **Unit:** `features/pwa/cache-rules.test.ts`: what is cached, page detection, when to
  re-cache the offline page.
- **E2E:** `e2e/pwa.spec.ts`, desktop Chromium:
  - Chromium reports no installability errors (`Page.getInstallabilityErrors`) and the worker
    controls scope `/`;
  - with the network off, a page request shows «Sem ligação» (`lang="pt-PT"`);
  - after switching the cookie to EN and reloading, offline shows «No connection».
- The offline page is in the screen harness (axe, one H1, overflow, PT/EN/pseudo).

To try it by hand: `pnpm build && pnpm start`, open the app, then DevTools › Application ›
Service workers (scope `/`) and Network › Offline. `next dev` doesn't register the worker.

## Extending (M4)

- **Offline log queue:** IndexedDB (`idb`) and `/api/sync/logs` (ADR-008). Add a Background
  Sync or retry path in the worker; logs never go through the runtime cache.
- **Guides offline:** a separate cache for recently opened guides, keyed per guide, with an
  expiration; guides are shared content, not user data.
- **Install prompt and push:** the worker already controls `/`; push handlers go in
  `service-worker/sw.ts`.

## The install prompt (#97)

`InstallBanner` (`features/pwa/install-banner.tsx`) leads the content in the app shell. It is
the Banner pattern, because design request R2 isn't drawn yet (TD-039). What it offers comes from
`installOffer` (`install-logic.ts`, unit-tested):

| Where                                                                            | What it shows                                                                                   |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Chrome or Edge, Android or desktop, when the browser fires `beforeinstallprompt` | «Instale o InoTooL» with «Instalar», which opens the browser's own dialog                       |
| Safari on iPhone and iPad (no prompt exists)                                     | How to add it: Partilhar → «Adicionar ao ecrã principal», which web push also needs there (#96) |
| Already installed (`display-mode: standalone`), dismissed, or another browser    | Nothing                                                                                         |

- **Catching the event early:** Chrome may fire `beforeinstallprompt` before React mounts, and
  only once per page, so the module keeps it from the moment it loads (a small store read with
  `useSyncExternalStore`). `preventDefault()` replaces Chrome's mini-infobar with our banner.
- **Dismissing:** the close button («Agora não») stores `inotool:install-dismissed` in
  `localStorage`: remembered per device, as the ticket asks, not per person. Installing also
  hides it for good. To show it again on a device, clear that key.
- **Banner close button:** `Banner` takes an optional `dismiss` (`label`, `onDismiss`), an
  icon button with a 44 px target on touch.
