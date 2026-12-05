import type { SignInInput } from './sign-in-input'

/**
 * Sign-in steps (brief §8, ADR-005), independent of Next.js and Supabase so every branch is
 * unit-tested with fakes (`sign-in.test.ts`). `actions.ts` wires in the real dependencies.
 *
 * 1. The database checks the rate limit, the active profile and the work ID (`verify_sign_in`).
 * 2. On success the server issues a normal Supabase session (magic-link token generated and
 *    verified server-side, never emailed), which sets the session cookies.
 * 3. The device and session are recorded (`open_app_session`).
 * 4. A device not seen for this person, other than on their very first sign-in, queues the
 *    new-device email N-04 with a «Não fui eu» link (#25). A failure here never blocks sign-in.
 */

export type VerifyResult =
  | { outcome: 'ok'; profileId: string }
  | { outcome: 'invalid' }
  | { outcome: 'deactivated' }
  | { outcome: 'locked'; retryAfter: string }

export type OpenedSession = {
  sessionId: string
  isNewDevice: boolean
  isFirstSignIn: boolean
}

export type SignInStep = 'verify' | 'issue-session' | 'open-session' | 'new-device-alert'

export type NewDeviceAlert = {
  profileId: string
  sessionId: string
  isShared: boolean
  userAgent: string
  os: string
}

export type SignInDeps = {
  /** Where failures are reported (server log; Sentry from #11). Never given personal data. */
  reportError?: (step: SignInStep, error: unknown) => void
  verify: (email: string, workId: string, ipHash: string) => Promise<VerifyResult>
  /** Issues the Supabase session for this email and sets its cookies. */
  issueSession: (email: string) => Promise<void>
  openSession: (args: {
    profileId: string
    deviceKey: string
    isShared: boolean
    userAgent: string
    os: string
  }) => Promise<OpenedSession>
  /** Queues N-04 for a new device. */
  alertNewDevice: (alert: NewDeviceAlert) => Promise<void>
}

export type SignInContext = {
  ipHash: string
  deviceKey: string
  userAgent: string
  os: string
}

/**
 * What the form shows (Figma 166:159). `invalid` never says which field was wrong;
 * `deactivated` only comes back when both were right; `unavailable` invites a retry.
 */
export type SignInResult =
  | { status: 'signed-in'; profileId: string; session: OpenedSession }
  | { status: 'invalid' }
  | { status: 'deactivated' }
  | { status: 'locked'; retryAfter: string }
  | { status: 'unavailable' }

export async function signIn(
  input: SignInInput,
  context: SignInContext,
  deps: SignInDeps,
): Promise<SignInResult> {
  let verified: VerifyResult
  try {
    verified = await deps.verify(input.email, input.workId, context.ipHash)
  } catch (error) {
    deps.reportError?.('verify', error)
    return { status: 'unavailable' }
  }

  if (verified.outcome === 'invalid') return { status: 'invalid' }
  if (verified.outcome === 'deactivated') return { status: 'deactivated' }
  if (verified.outcome === 'locked') return { status: 'locked', retryAfter: verified.retryAfter }

  try {
    await deps.issueSession(input.email)
  } catch (error) {
    deps.reportError?.('issue-session', error)
    return { status: 'unavailable' }
  }

  let session: OpenedSession
  try {
    session = await deps.openSession({
      profileId: verified.profileId,
      deviceKey: context.deviceKey,
      isShared: !input.keepSignedIn,
      userAgent: context.userAgent,
      os: context.os,
    })
  } catch (error) {
    deps.reportError?.('open-session', error)
    return { status: 'unavailable' }
  }

  if (session.isNewDevice && !session.isFirstSignIn) {
    try {
      await deps.alertNewDevice({
        profileId: verified.profileId,
        sessionId: session.sessionId,
        isShared: !input.keepSignedIn,
        userAgent: context.userAgent,
        os: context.os,
      })
    } catch (error) {
      // The person is signed in; the alert is reported, not shown to them.
      deps.reportError?.('new-device-alert', error)
    }
  }

  return { status: 'signed-in', profileId: verified.profileId, session }
}
