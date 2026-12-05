import { createHmac } from 'node:crypto'

/**
 * The client's IP from the proxy headers. Vercel sets `x-forwarded-for` (first entry is the
 * client); `x-real-ip` is the fallback. Never stored in clear: see `hashIp`.
 */
export function clientIp(headers: Headers): string {
  // An empty header value counts as missing, so these check for content, not only null.
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  if (forwarded) return forwarded
  const realIp = headers.get('x-real-ip')?.trim()
  if (realIp) return realIp
  return 'unknown'
}

/**
 * Keyed hash of the IP for the rate limit (`sign_in_attempts.ip_hash`): the same IP always maps
 * to the same value, but the table never holds an address (GDPR data minimisation).
 */
export function hashIp(ip: string, key: string): string {
  return createHmac('sha256', key).update(ip).digest('hex')
}

/** A short OS name for the session list and the new-device email («iPhone», «Windows»…). */
export function osFromUserAgent(userAgent: string): string {
  const ua = userAgent.toLowerCase()
  if (ua.includes('iphone')) return 'iPhone'
  if (ua.includes('ipad')) return 'iPad'
  if (ua.includes('android')) return 'Android'
  if (ua.includes('windows')) return 'Windows'
  if (ua.includes('mac os') || ua.includes('macintosh')) return 'macOS'
  if (ua.includes('cros')) return 'ChromeOS'
  if (ua.includes('linux')) return 'Linux'
  return 'Other'
}

/** A short browser name for the new-device emails («Chrome», «Safari»…). Order matters: Edge
 * and Samsung Internet also say "Chrome", and Chrome also says "Safari". */
export function browserFromUserAgent(userAgent: string): string {
  const ua = userAgent.toLowerCase()
  if (ua.includes('edg/') || ua.includes('edga/') || ua.includes('edgios/')) return 'Edge'
  if (ua.includes('samsungbrowser/')) return 'Samsung Internet'
  if (ua.includes('opr/') || ua.includes('opera')) return 'Opera'
  if (ua.includes('firefox/') || ua.includes('fxios/')) return 'Firefox'
  if (ua.includes('chrome/') || ua.includes('crios/')) return 'Chrome'
  if (ua.includes('safari/')) return 'Safari'
  return 'Other'
}
