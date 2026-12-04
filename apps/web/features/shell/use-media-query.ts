'use client'

import { useSyncExternalStore } from 'react'

/**
 * Whether a media query matches, or `null` during server rendering and hydration (the server
 * can't know the screen). Callers render nothing for `null`, so the first paint never shows
 * the wrong layout.
 */
export function useMediaQuery(query: string): boolean | null {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => {
        list.removeEventListener('change', onChange)
      }
    },
    () => window.matchMedia(query).matches,
    () => null,
  )
}

/** Desktop breakpoint (Figma Layout 15:103): 1280 px, `--breakpoint-desktop`. */
export const DESKTOP_QUERY = '(min-width: 80rem)'
