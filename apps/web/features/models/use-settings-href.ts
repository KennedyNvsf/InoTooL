'use client'

import type { Route } from 'next'
import { useSearchParams } from 'next/navigation'
import { useCallback } from 'react'

/**
 * Builds a `/settings/models` link from the current query: `null` removes a key. The selected
 * model, the open field and the open form all live in the URL, so a reload or a shared link opens
 * the same state (CLAUDE.md, Rendering).
 */
export function useSettingsHref() {
  const params = useSearchParams()
  return useCallback(
    (changes: Record<string, string | null>): Route => {
      const next = new URLSearchParams(params)
      for (const [key, value] of Object.entries(changes)) {
        if (value === null) next.delete(key)
        else next.set(key, value)
      }
      const query = next.toString()
      return `/settings/models${query ? `?${query}` : ''}` as Route
    },
    [params],
  )
}
