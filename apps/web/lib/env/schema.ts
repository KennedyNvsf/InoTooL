import { z } from 'zod'

/**
 * Environment contract (CLAUDE.md "Environment variables"). Public values are inlined into
 * the browser bundle at build time; server values must never reach it. Supabase uses the
 * publishable/secret API keys (legacy anon/service_role keys are retired, ADR-003).
 */
export const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().startsWith('sb_publishable_'),
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: z.string().min(1),
  NEXT_PUBLIC_APP_URL: z.url(),
  // Sentry (#11): the browser SDK needs the DSN, which is public by design. Optional: without
  // it Sentry stays off (docs/guides/observability.md).
  NEXT_PUBLIC_SENTRY_DSN: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.url().optional(),
  ),
})

export const serverEnvSchema = z.object({
  SUPABASE_SECRET_KEY: z.string().startsWith('sb_secret_'),
  RESEND_API_KEY: z.string().startsWith('re_'),
  EMAIL_FROM: z.string().min(3),
  // Outside production every email goes to this inbox instead of the real recipient (until the
  // inovafil.pt DNS is ready, the NortBrand test inbox). Without it, nothing is sent.
  EMAIL_TEST_INBOX: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.email().optional(),
  ),
  // 'live' sends to real recipients, and only takes effect when VERCEL_ENV is 'production'.
  EMAIL_DELIVERY: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.enum(['test-inbox', 'live']).optional(),
  ),
  // Set by Vercel on every deployment; unset locally and in CI.
  VERCEL_ENV: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.enum(['production', 'preview', 'development']).optional(),
  ),
  VAPID_PRIVATE_KEY: z.string().min(1),
  VAPID_SUBJECT: z.string().regex(/^(mailto:|https:\/\/)/, 'mailto: or https:// URL'),
  DISPATCHER_SECRET: z.string().min(32),
  NAO_FUI_EU_TOKEN_SECRET: z.string().min(32),
  // Optional: an empty value in .env counts as unset.
  // Build-time only (source map upload); never read at runtime or bundled.
  SENTRY_AUTH_TOKEN: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().optional(),
  ),
  SENTRY_ORG: z.preprocess((value) => (value === '' ? undefined : value), z.string().optional()),
  SENTRY_PROJECT: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().optional(),
  ),
  // Content-Security-Policy mode (#30): report-only by default on previews, enforced elsewhere;
  // set `enforce` on previews once they show no violations (docs/guides/security.md).
  CSP_MODE: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.enum(['enforce', 'report-only']).optional(),
  ),
  // Test only: enables the pseudo-locale cookie and dev-only routes such as the component
  // gallery, so the e2e harness can check them on a production build (docs/guides/testing.md).
  // Never set on Vercel.
  E2E_MODE: z.preprocess((value) => (value === '' ? undefined : value), z.literal('1').optional()),
})

export type PublicEnv = z.infer<typeof publicEnvSchema>
export type ServerEnv = z.infer<typeof serverEnvSchema>

export function formatEnvError(scope: string, error: z.ZodError): string {
  const fields = error.issues.map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
  return `Invalid ${scope} environment variables:\n${fields.join('\n')}`
}
