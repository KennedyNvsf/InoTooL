import type * as Sentry from '@sentry/nextjs'

import { scrubBreadcrumb, scrubEvent } from './scrub'

type SentryOptions = NonNullable<Parameters<typeof Sentry.init>[0]>

/**
 * Sentry settings shared by the browser, Node and Edge (brief §18, #11): errors only, EU data
 * region (the DSN's host), nothing personal collected, and every event scrubbed on its way out.
 * Without a DSN the SDK stays off, so local development and CI run without Sentry.
 */
export function sentryOptions(dsn: string | undefined): SentryOptions {
  return {
    dsn,
    enabled: Boolean(dsn),
    environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.VERCEL_ENV ?? 'development',
    // Errors only: no tracing, so the free event quota lasts. No Replay, no feedback widget.
    tracesSampleRate: 0,
    // Collect no user info, cookies, headers, bodies, query strings or local variables.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      stackFrameVariables: false,
    },
    beforeSend: (event) => scrubEvent(event),
    beforeBreadcrumb: (breadcrumb) => scrubBreadcrumb(breadcrumb),
  }
}
