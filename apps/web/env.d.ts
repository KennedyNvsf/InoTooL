// Every variable the app reads, so `process.env.X` is typed and typos fail typecheck.
// Values are `string | undefined` here; lib/env/ validates them with Zod.
declare namespace NodeJS {
  interface ProcessEnv {
    readonly CI?: string
    readonly NEXT_RUNTIME?: 'nodejs' | 'edge'

    readonly NEXT_PUBLIC_SUPABASE_URL?: string
    readonly NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string
    readonly NEXT_PUBLIC_VAPID_PUBLIC_KEY?: string
    readonly NEXT_PUBLIC_APP_URL?: string
    readonly NEXT_PUBLIC_SENTRY_DSN?: string
    readonly NEXT_PUBLIC_VERCEL_ENV?: 'production' | 'preview' | 'development'
    readonly VERCEL_ENV?: 'production' | 'preview' | 'development'

    readonly SUPABASE_SECRET_KEY?: string
    readonly RESEND_API_KEY?: string
    readonly EMAIL_FROM?: string
    readonly VAPID_PRIVATE_KEY?: string
    readonly VAPID_SUBJECT?: string
    readonly DISPATCHER_SECRET?: string
    readonly NAO_FUI_EU_TOKEN_SECRET?: string
    readonly SENTRY_AUTH_TOKEN?: string
    readonly SENTRY_ORG?: string
    readonly SENTRY_PROJECT?: string
  }
}
