/**
 * What the service worker may keep on the device (ticket #9, ADR-008). Pure rules, shared by
 * the worker (`service-worker/sw.ts`) and its unit tests.
 *
 * Only files that are the same for everyone are cached: the build's JS and CSS, fonts and
 * icons. Pages, data and API responses are never cached, because workshop laptops and section
 * tablets are shared and one person's page must never be shown to the next (CLAUDE.md,
 * Rendering). Offline, a page request gets the offline page instead.
 */

/** The offline page, cached per device in the language of the locale cookie. */
export const OFFLINE_URL = '/offline'

export const CACHE_NAMES = {
  /** The offline page only. */
  offline: 'inotool-offline',
  /** Hashed build files under /_next/static: immutable, so cache first. */
  static: 'inotool-static',
  /** Fonts and images: refreshed in the background. */
  media: 'inotool-media',
} as const

/** Remembers which language the cached offline page is in (localStorage key). */
export const OFFLINE_LOCALE_KEY = 'inotool-offline-locale'

export type CacheRule = 'static' | 'media' | 'none'

export type RequestFacts = {
  url: URL
  sameOrigin: boolean
  method: string
  /** `Request.destination`: "document", "script", "style", "font", "image", "" (fetch)… */
  destination: string
}

/** Paths that must always go to the network, whatever they return. */
const NEVER_CACHE = ['/api/', '/serwist/', '/offline']

export function cacheRuleFor({ url, sameOrigin, method, destination }: RequestFacts): CacheRule {
  if (!sameOrigin || method !== 'GET') return 'none'
  if (NEVER_CACHE.some((prefix) => url.pathname.startsWith(prefix))) return 'none'
  if (url.pathname.startsWith('/_next/static/')) return 'static'
  if (destination === 'font' || destination === 'image' || url.pathname.startsWith('/icons/')) {
    return 'media'
  }
  return 'none'
}

/** A page load: when the network fails, it gets the offline page. */
export function isPageRequest(destination: string, mode: string): boolean {
  return mode === 'navigate' || destination === 'document'
}

/** The cached offline page must be fetched again when the person's language changed. */
export function needsOfflineRecache(cachedLocale: string | null, currentLocale: string): boolean {
  return cachedLocale !== currentLocale
}
