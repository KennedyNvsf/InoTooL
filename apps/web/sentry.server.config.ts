import * as Sentry from '@sentry/nextjs'

import { sentryOptions } from '@/lib/observability/sentry-options'

// Node runtime (Server Components, Server Actions, Route Handlers). Loaded by instrumentation.ts.
Sentry.init(sentryOptions(process.env.NEXT_PUBLIC_SENTRY_DSN))
