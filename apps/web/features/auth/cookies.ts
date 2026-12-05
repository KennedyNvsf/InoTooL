/**
 * Cookies set by sign-in, besides Supabase's own session cookies.
 *
 * - Device key: a long-lived random ID, separate from the session (brief §8), so the 15-minute
 *   shared-device sign-out doesn't make a known device look new. Not httpOnly: the sign-in page
 *   mirrors it in localStorage and restores it if the cookie is cleared (#23).
 * - App session: which `app_sessions` row this browser is, for shared-device sign-out (#26) and
 *   «Não fui eu» (#25). httpOnly.
 */
export const DEVICE_COOKIE = 'inotool-device'
export const APP_SESSION_COOKIE = 'inotool-session'

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365

/**
 * `Secure` on HTTPS (every deployment). The e2e server runs plain HTTP on 127.0.0.1, where a
 * Secure cookie would be dropped, so it follows NEXT_PUBLIC_APP_URL.
 */
const secure = (process.env.NEXT_PUBLIC_APP_URL ?? 'https://').startsWith('https://')

export const deviceCookieOptions = {
  httpOnly: false,
  secure,
  sameSite: 'lax',
  path: '/',
  maxAge: ONE_YEAR_SECONDS,
} as const

export const appSessionCookieOptions = {
  httpOnly: true,
  secure,
  sameSite: 'lax',
  path: '/',
} as const
