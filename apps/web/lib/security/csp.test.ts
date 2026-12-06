import { describe, expect, it } from 'vitest'

import { buildCsp, createNonce, cspHeaderName, cspMode } from './csp'

const base = { nonce: 'abc123', supabaseUrl: 'https://ref.supabase.co/', dev: false, https: true }

function directive(policy: string, name: string): string | undefined {
  return policy.split('; ').find((part) => part.startsWith(`${name} `) || part === name)
}

describe('buildCsp', () => {
  it('locks scripts to the nonce with strict-dynamic and no eval in production', () => {
    const script = directive(buildCsp(base), 'script-src')
    expect(script).toBe("script-src 'self' 'nonce-abc123' 'strict-dynamic'")
  })

  it('allows eval only in development', () => {
    expect(directive(buildCsp({ ...base, dev: true }), 'script-src')).toContain("'unsafe-eval'")
  })

  it('lets the browser reach Supabase and YouTube nocookie, nothing else', () => {
    const policy = buildCsp(base)
    expect(directive(policy, 'connect-src')).toBe("connect-src 'self' https://ref.supabase.co")
    expect(directive(policy, 'frame-src')).toBe('frame-src https://www.youtube-nocookie.com')
  })

  it('adds the Sentry ingest host only when a DSN is set', () => {
    const policy = buildCsp({
      ...base,
      sentryDsn: 'https://key@o123.ingest.de.sentry.io/456',
    })
    expect(directive(policy, 'connect-src')).toBe(
      "connect-src 'self' https://ref.supabase.co https://o123.ingest.de.sentry.io",
    )
  })

  it('blocks framing, plugins and foreign forms and base URLs', () => {
    const policy = buildCsp(base)
    expect(directive(policy, 'frame-ancestors')).toBe("frame-ancestors 'none'")
    expect(directive(policy, 'object-src')).toBe("object-src 'none'")
    expect(directive(policy, 'form-action')).toBe("form-action 'self'")
    expect(directive(policy, 'base-uri')).toBe("base-uri 'self'")
    expect(directive(policy, 'worker-src')).toBe("worker-src 'self'")
  })

  it('upgrades insecure requests only over HTTPS', () => {
    expect(buildCsp(base)).toContain('upgrade-insecure-requests')
    expect(buildCsp({ ...base, https: false })).not.toContain('upgrade-insecure-requests')
  })
})

describe('createNonce', () => {
  it('is base64 of 16 random bytes and different every time', () => {
    const first = createNonce()
    expect(first).toMatch(/^[A-Za-z0-9+/]{22}==$/)
    expect(createNonce()).not.toBe(first)
  })
})

describe('cspMode', () => {
  it('is report-only on previews until enforced, enforced elsewhere', () => {
    expect(cspMode({ VERCEL_ENV: 'preview' })).toBe('report-only')
    expect(cspMode({ VERCEL_ENV: 'preview', CSP_MODE: 'enforce' })).toBe('enforce')
    expect(cspMode({ VERCEL_ENV: 'production' })).toBe('enforce')
    expect(cspMode({})).toBe('enforce')
    expect(cspHeaderName('report-only')).toBe('Content-Security-Policy-Report-Only')
  })
})
