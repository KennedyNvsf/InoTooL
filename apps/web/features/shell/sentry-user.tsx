'use client'

import * as Sentry from '@sentry/nextjs'
import { useEffect } from 'react'

/** Error reports name the signed-in person by profile UUID only: no name, email or IP (#11). */
export function SentryUser({ id }: { id: string }) {
  useEffect(() => {
    Sentry.setUser({ id })
    return () => {
      Sentry.setUser(null)
    }
  }, [id])
  return null
}
