import { render } from '@react-email/components'
import type { ReactElement } from 'react'
import type { z } from 'zod'

import type { EmailEvent } from './index'
import type { EmailLocale } from './messages'
import { LogVoidedEmail, logVoidedPayload, logVoidedSubject } from './templates/log-voided'
import { NewDeviceEmail, newDevicePayload, newDeviceSubject } from './templates/new-device'
import {
  TaskAlertEmail,
  taskAlertPayload,
  taskAlertSubject,
  type TaskAlertKind,
} from './templates/task-alert'
import { TestEmail, testEmailPayload, testEmailSubject } from './templates/test-email'
import {
  UnrecognisedSignInEmail,
  unrecognisedSignInPayload,
  unrecognisedSignInSubject,
} from './templates/unrecognised-sign-in'

const TASK_KIND = {
  task_assigned: 'assigned',
  task_due_soon: 'dueSoon',
  task_overdue: 'overdue',
} as const satisfies Record<string, TaskAlertKind>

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

function parse<T>(event: EmailEvent, schema: z.ZodType<T>, payload: unknown): T {
  const parsed = schema.safeParse(payload)
  if (!parsed.success) throw new EmailTemplateError(`Invalid payload for ${event}`)
  return parsed.data
}

async function toEmail(subject: string, element: ReactElement): Promise<RenderedEmail> {
  return {
    subject,
    html: await render(element),
    text: await render(element, { plainText: true }),
  }
}

/**
 * Renders the email for an outbox row. The payload comes from the database as JSON, so each
 * template validates its own.
 */
export async function renderEmail(
  event: EmailEvent,
  payload: unknown,
  context: RenderContext,
): Promise<RenderedEmail> {
  const { locale } = context
  switch (event) {
    case 'test_email': {
      const data = parse(event, testEmailPayload, payload)
      return toEmail(testEmailSubject(locale), <TestEmail {...context} {...data} />)
    }
    case 'new_device': {
      const data = parse(event, newDevicePayload, payload)
      return toEmail(
        newDeviceSubject(locale),
        <NewDeviceEmail locale={locale} recipientName={context.recipientName} {...data} />,
      )
    }
    case 'unrecognised_sign_in': {
      const data = parse(event, unrecognisedSignInPayload, payload)
      return toEmail(
        unrecognisedSignInSubject(locale, data.personName),
        <UnrecognisedSignInEmail locale={locale} recipientName={context.recipientName} {...data} />,
      )
    }
    case 'task_assigned':
    case 'task_due_soon':
    case 'task_overdue': {
      const kind = TASK_KIND[event]
      const data = parse(event, taskAlertPayload, payload)
      return toEmail(
        taskAlertSubject(kind, locale, data),
        <TaskAlertEmail kind={kind} {...context} {...data} />,
      )
    }
    case 'log_voided': {
      const data = parse(event, logVoidedPayload, payload)
      return toEmail(logVoidedSubject(locale, data), <LogVoidedEmail {...context} {...data} />)
    }
  }
}
