import { createHmac, timingSafeEqual } from 'node:crypto'

import { z } from 'zod'

/**
 * «Não fui eu» link token (ADR-005, #25): `<link id>.<HMAC-SHA256 of the id>`, base64url.
 * The signature stops anyone forging or guessing a link; the database row (`not_me_links`)
 * makes it single-use and expiring. Pure, so it is unit-tested without a server.
 */

const uuid = z.uuid()

function signature(linkId: string, secret: string): Buffer {
  return createHmac('sha256', secret).update(`not-me:${linkId}`).digest()
}

export function signNotMeToken(linkId: string, secret: string): string {
  return `${linkId}.${signature(linkId, secret).toString('base64url')}`
}

/** The link id when the token is well formed and signed with this secret; otherwise null. */
export function verifyNotMeToken(token: string, secret: string): string | null {
  const [linkId, sig, ...rest] = token.split('.')
  if (!linkId || !sig || rest.length > 0 || !uuid.safeParse(linkId).success) return null

  const expected = signature(linkId, secret)
  const given = Buffer.from(sig, 'base64url')
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
  return linkId
}

export function notMeUrl(appUrl: string, token: string): string {
  const url = new URL('/nao-fui-eu', appUrl)
  url.searchParams.set('token', token)
  return url.toString()
}
