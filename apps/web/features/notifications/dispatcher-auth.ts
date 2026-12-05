import { createHash, timingSafeEqual } from 'node:crypto'

/**
 * Checks `Authorization: Bearer <DISPATCHER_SECRET>`. Compares SHA-256 digests in constant time,
 * so neither the secret's length nor its content leaks through timing.
 */
export function isDispatcherAuthorised(header: string | null, secret: string): boolean {
  if (!header?.startsWith('Bearer ')) return false
  const digest = (value: string) => createHash('sha256').update(value).digest()
  return timingSafeEqual(digest(header.slice('Bearer '.length)), digest(secret))
}
