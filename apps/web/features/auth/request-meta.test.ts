import { describe, expect, it } from 'vitest'

import { clientIp, hashIp, osFromUserAgent } from './request-meta'

describe('clientIp', () => {
  it('takes the first x-forwarded-for entry', () => {
    expect(clientIp(new Headers({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' }))).toBe(
      '203.0.113.7',
    )
  })

  it('falls back to x-real-ip, then "unknown"', () => {
    expect(clientIp(new Headers({ 'x-real-ip': '198.51.100.2' }))).toBe('198.51.100.2')
    expect(clientIp(new Headers())).toBe('unknown')
  })
})

describe('hashIp', () => {
  it('is stable for the same IP and key, and never the IP itself', () => {
    const first = hashIp('203.0.113.7', 'key')
    expect(hashIp('203.0.113.7', 'key')).toBe(first)
    expect(first).not.toContain('203.0.113.7')
    expect(first).toMatch(/^[0-9a-f]{64}$/)
  })

  it('differs by key, so another deployment cannot match the values', () => {
    expect(hashIp('203.0.113.7', 'key-a')).not.toBe(hashIp('203.0.113.7', 'key-b'))
  })
})

describe('osFromUserAgent', () => {
  it.each([
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 'iPhone'],
    ['Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)', 'iPad'],
    ['Mozilla/5.0 (Linux; Android 15; Pixel 7)', 'Android'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Windows'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)', 'macOS'],
    ['Mozilla/5.0 (X11; Linux x86_64)', 'Linux'],
    ['curl/8.0', 'Other'],
  ])('%s → %s', (userAgent, os) => {
    expect(osFromUserAgent(userAgent)).toBe(os)
  })
})
