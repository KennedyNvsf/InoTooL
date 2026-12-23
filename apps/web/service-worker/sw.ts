/// <reference lib="esnext" />
/// <reference lib="webworker" />
/**
 * InoTooL service worker (ticket #9, ADR-008), bundled with esbuild by
 * `app/serwist/[path]/route.ts` at build time and served at /serwist/sw.js with scope "/".
 *
 * - Precaches the build's JS and CSS (the app shell) from the injected manifest.
 * - Runtime-caches only shared files (`cacheRuleFor`); pages and data always need the network.
 * - A page request that fails offline gets /offline, cached at install in the locale cookie's
 *   language and refreshed by the page when the language changes (`OfflineCacheSync`).
 * - A new deploy activates at once (skipWaiting + clientsClaim); old precache entries go.
 * - Web push (#96): shows the task alert; a tap focuses an open InoTooL window on the task, or
 *   opens one. Only this app's pages are ever opened.
 */
import type { PrecacheEntry, SerwistGlobalConfig } from 'serwist'
import { CacheFirst, ExpirationPlugin, NetworkOnly, Serwist, StaleWhileRevalidate } from 'serwist'

import { CACHE_NAMES, cacheRuleFor, isPageRequest, OFFLINE_URL } from '../features/pwa/cache-rules'
import { parsePush, pushTarget } from '../features/pwa/push-message'

declare global {
  // Augmenting the global scope needs `interface` (declaration merging).
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined
  }
}

declare const self: ServiceWorkerGlobalScope

const DAY_SECONDS = 24 * 60 * 60

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  runtimeCaching: [
    {
      matcher: ({ url, request, sameOrigin }) =>
        cacheRuleFor({
          url,
          sameOrigin,
          method: request.method,
          destination: request.destination,
        }) === 'static',
      handler: new CacheFirst({
        cacheName: CACHE_NAMES.static,
        plugins: [new ExpirationPlugin({ maxEntries: 400, maxAgeSeconds: 30 * DAY_SECONDS })],
      }),
    },
    {
      matcher: ({ url, request, sameOrigin }) =>
        cacheRuleFor({
          url,
          sameOrigin,
          method: request.method,
          destination: request.destination,
        }) === 'media',
      handler: new StaleWhileRevalidate({
        cacheName: CACHE_NAMES.media,
        plugins: [new ExpirationPlugin({ maxEntries: 80, maxAgeSeconds: 30 * DAY_SECONDS })],
      }),
    },
    {
      // Pages always come from the network; when it fails, the catch handler answers.
      matcher: ({ request }) => isPageRequest(request.destination, request.mode),
      handler: new NetworkOnly(),
    },
  ],
})

/** Cache the offline page at install, in the language of the cookie sent with the request. */
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAMES.offline)
      .then((cache) =>
        cache.add(new Request(OFFLINE_URL, { cache: 'reload', credentials: 'same-origin' })),
      ),
  )
})

serwist.setCatchHandler(async ({ request }) => {
  if (isPageRequest(request.destination, request.mode)) {
    const cache = await caches.open(CACHE_NAMES.offline)
    const page = await cache.match(OFFLINE_URL)
    if (page) return page
  }
  return Response.error()
})

self.addEventListener('push', (event) => {
  let data: unknown = null
  try {
    data = event.data?.json()
  } catch {
    data = null
  }
  const push = parsePush(data)
  if (!push) return
  event.waitUntil(
    self.registration.showNotification(push.title, {
      body: push.body,
      tag: push.tag,
      icon: '/icons/192',
      badge: '/icons/192',
      data: { url: push.url },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const data: unknown = event.notification.data
  const url =
    typeof data === 'object' && data !== null && 'url' in data
      ? pushTarget(data.url, self.location.origin)
      : '/'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windows) => {
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin)
      if (open) {
        await open.focus()
        await open.navigate(url)
        return
      }
      await self.clients.openWindow(url)
    }),
  )
})

serwist.addEventListeners()
