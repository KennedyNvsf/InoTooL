import { verifyNotMeToken } from './not-me-token'

/**
 * «Não fui eu» (ADR-005, #25), independent of Next.js and Supabase so every branch is
 * unit-tested (`not-me.test.ts`). `not-me-actions.ts` wires in the real dependencies.
 *
 * The link in N-04 opens a confirmation page; only the confirm button (a POST) spends it, so
 * mail scanners that open links can't sign people out by themselves.
 */

export type NotMeOutcome =
  | { status: 'done'; teamLeadName: string | null }
  | { status: 'used' }
  | { status: 'expired' }
  | { status: 'invalid' }
  | { status: 'error' }

export type NotMeDeps = {
  secret: string
  /** `use_not_me_link`: spends the link, revokes every session, queues N-06. */
  spendLink: (linkId: string) => Promise<{ outcome: string; teamLeadName: string | null }>
  /** Sends the queued N-06 after the response. */
  dispatch: () => void
  reportError?: (error: unknown) => void
}

export async function confirmNotMe(token: string, deps: NotMeDeps): Promise<NotMeOutcome> {
  const linkId = verifyNotMeToken(token, deps.secret)
  if (!linkId) return { status: 'invalid' }

  let result: Awaited<ReturnType<NotMeDeps['spendLink']>>
  try {
    result = await deps.spendLink(linkId)
  } catch (error) {
    deps.reportError?.(error)
    return { status: 'error' }
  }

  switch (result.outcome) {
    case 'ok':
      deps.dispatch()
      return { status: 'done', teamLeadName: result.teamLeadName }
    case 'used':
      return { status: 'used' }
    case 'expired':
      return { status: 'expired' }
    default:
      return { status: 'invalid' }
  }
}
