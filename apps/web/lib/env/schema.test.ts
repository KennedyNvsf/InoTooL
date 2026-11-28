import { describe, expect, it } from 'vitest'

import { formatEnvError, publicEnvSchema, serverEnvSchema } from './schema'

const validPublic = {
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54421',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_example',
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: 'BExampleVapidPublicKey',
  NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
}

const validServer = {
  SUPABASE_SECRET_KEY: 'sb_secret_example',
  RESEND_API_KEY: 're_example',
  EMAIL_FROM: 'InoTooL <avisos@example.test>',
  VAPID_PRIVATE_KEY: 'example-private-key',
  VAPID_SUBJECT: 'mailto:dev@example.test',
  DISPATCHER_SECRET: 'x'.repeat(32),
  NAO_FUI_EU_TOKEN_SECRET: 'y'.repeat(32),
}

describe('environment schemas', () => {
  it('accept a complete environment', () => {
    expect(publicEnvSchema.safeParse(validPublic).success).toBe(true)
    expect(serverEnvSchema.safeParse(validServer).success).toBe(true)
  })

  it('reject a secret key placed where the publishable key belongs', () => {
    const result = publicEnvSchema.safeParse({
      ...validPublic,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_leaked',
    })
    expect(result.success).toBe(false)
  })

  it('reject short shared secrets', () => {
    expect(serverEnvSchema.safeParse({ ...validServer, DISPATCHER_SECRET: 'short' }).success).toBe(
      false,
    )
  })

  it('name every invalid variable without printing its value', () => {
    const result = serverEnvSchema.safeParse({ ...validServer, SUPABASE_SECRET_KEY: 'oops' })
    expect(result.success).toBe(false)
    if (result.success) return
    const message = formatEnvError('server', result.error)
    expect(message).toContain('SUPABASE_SECRET_KEY')
    expect(message).not.toContain('oops')
  })
})
