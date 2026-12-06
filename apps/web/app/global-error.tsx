'use client'

import * as Sentry from '@sentry/nextjs'
import { useEffect } from 'react'

import './globals.css'

/**
 * Last-resort error page: it replaces the root layout, so there is no locale or translation
 * provider here and the message is in both languages. Reports the error to Sentry (scrubbed,
 * #11). Nearest drawn pattern until the error page lands in Figma (design request R3, TD-008).
 */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    Sentry.captureException(error)
  }, [error])

  return (
    <html lang="pt-PT">
      <body className="bg-bg-default text-text-primary">
        <main className="mx-auto flex min-h-dvh max-w-content-max flex-col justify-center gap-2 px-4 tablet:px-6">
          <h1 className="type-m-title tablet:type-title-l">Algo correu mal</h1>
          <p className="type-m-body text-text-secondary tablet:type-body">
            Tente de novo dentro de momentos. Os registos guardados neste dispositivo não se perdem.
          </p>
          <p lang="en" className="type-body-sm text-text-tertiary">
            Something went wrong. Please try again in a moment.
          </p>
          <p className="mt-4">
            <button
              type="button"
              onClick={() => {
                window.location.reload()
              }}
              className="type-m-label text-text-brand underline underline-offset-4 tablet:type-label"
            >
              Tentar de novo · Try again
            </button>
          </p>
        </main>
      </body>
    </html>
  )
}
