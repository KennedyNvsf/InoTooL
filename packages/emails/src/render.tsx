import { render } from '@react-email/components'

import type { EmailEvent } from './index'
import type { EmailLocale } from './messages'
import { TestEmail, testEmailPayload, testEmailSubject } from './templates/test-email'

export type RenderContext = {
  locale: EmailLocale
  recipientName: string
  /** Absolute app URL, for links in the email. */
  appUrl: string
}

export type RenderedEmail = { subject: string; html: string; text: string }

/** Thrown when an event has no template yet or its payload doesn't match: never retried. */
export class EmailTemplateError extends Error {
  override name = 'EmailTemplateError'
}

/**
 * Renders the email for an outbox row. The payload comes from the database as JSON, so each
 * template validates its own. Templates for task alerts (M4) and N-04/N-06 (#25) are added here.
 */
export async function renderEmail(
  event: EmailEvent,
  payload: unknown,
  context: RenderContext,
): Promise<RenderedEmail> {
  switch (event) {
    case 'test_email': {
      const parsed = testEmailPayload.safeParse(payload)
      if (!parsed.success) throw new EmailTemplateError(`Invalid payload for ${event}`)
      const element = <TestEmail {...context} {...parsed.data} />
      return {
        subject: testEmailSubject(context.locale),
        html: await render(element),
        text: await render(element, { plainText: true }),
      }
    }
    case 'task_assigned':
    case 'task_due_soon':
    case 'task_overdue':
    case 'new_device':
    case 'unrecognised_sign_in':
    case 'log_voided':
      throw new EmailTemplateError(`No email template for ${event} yet`)
  }
}
