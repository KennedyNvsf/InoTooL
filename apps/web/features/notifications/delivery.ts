/**
 * Who an email may go to. Fail-closed: real recipients only on the production deployment with
 * EMAIL_DELIVERY=live; everywhere else the test inbox, or nothing (CLAUDE.md: until the
 * inovafil.pt DNS, email only goes to the NortBrand test inbox). Guide: docs/guides/notifications.md
 */
export type DeliveryPolicy =
  { mode: 'live' } | { mode: 'test-inbox'; inbox: string } | { mode: 'blocked'; reason: string }

type DeliveryEnv = {
  EMAIL_DELIVERY?: 'test-inbox' | 'live' | undefined
  EMAIL_TEST_INBOX?: string | undefined
  VERCEL_ENV?: 'production' | 'preview' | 'development' | undefined
}

export function deliveryPolicy(env: DeliveryEnv): DeliveryPolicy {
  if (env.EMAIL_DELIVERY === 'live' && env.VERCEL_ENV === 'production') return { mode: 'live' }
  if (env.EMAIL_TEST_INBOX) return { mode: 'test-inbox', inbox: env.EMAIL_TEST_INBOX }
  return {
    mode: 'blocked',
    reason: 'EMAIL_TEST_INBOX is not set; outside production email only goes to the test inbox',
  }
}

export type ResolvedRecipient = { to: string; subject: string } | { blocked: string }

/** The address to send to and the subject, marked with the real recipient in test-inbox mode. */
export function resolveRecipient(
  policy: DeliveryPolicy,
  recipient: string,
  subject: string,
): ResolvedRecipient {
  switch (policy.mode) {
    case 'live':
      return { to: recipient, subject }
    case 'test-inbox':
      return { to: policy.inbox, subject: `[Teste → ${recipient}] ${subject}` }
    case 'blocked':
      return { blocked: policy.reason }
  }
}
