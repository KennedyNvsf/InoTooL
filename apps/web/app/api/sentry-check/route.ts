import { notFound } from 'next/navigation'

import { getCurrentPerson } from '@/lib/auth/current-person'

/**
 * Throws on purpose so a Team Lead can check that server errors reach Sentry with a readable
 * stack trace and nothing personal (#11, docs/guides/observability.md). Anyone else gets a 404.
 */
export async function GET(): Promise<never> {
  const person = await getCurrentPerson()
  if (person?.role !== 'team_lead') notFound()
  throw new Error('Sentry server check: thrown on purpose by /api/sentry-check')
}
