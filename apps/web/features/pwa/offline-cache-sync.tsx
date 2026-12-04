'use client'

import { useEffect } from 'react'

import { CACHE_NAMES, needsOfflineRecache, OFFLINE_LOCALE_KEY, OFFLINE_URL } from './cache-rules'

/**
 * Keeps the cached offline page in the person's language (ADR-012): the service worker caches
 * /offline at install with the locale cookie of that moment; when the language changes later,
 * this fetches the page again into the same cache. Renders nothing.
 */
export function OfflineCacheSync({ locale }: { locale: string }) {
  useEffect(() => {
    if (!('caches' in window) || !navigator.serviceWorker.controller) return
    if (!needsOfflineRecache(window.localStorage.getItem(OFFLINE_LOCALE_KEY), locale)) return

    void caches
      .open(CACHE_NAMES.offline)
      .then((cache) => cache.add(new Request(OFFLINE_URL, { cache: 'reload' })))
      .then(() => {
        window.localStorage.setItem(OFFLINE_LOCALE_KEY, locale)
      })
      .catch(() => undefined) // offline right now: try again on the next page load
  }, [locale])

  return null
}
