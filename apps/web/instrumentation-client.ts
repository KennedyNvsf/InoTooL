import * as Sentry from '@sentry/nextjs'

import { sentryOptions } from '@/lib/observability/sentry-options'

// Browser errors (#11). Errors only: no tracing, no Session Replay, no feedback widget.
Sentry.init(sentryOptions(process.env.NEXT_PUBLIC_SENTRY_DSN))

// Lets the SDK follow client-side navigations, so errors carry the right route.
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart
