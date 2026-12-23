/**
 * Notification events that send email (brief §11, ADR-007). Each event gets a React Email
 * template in PT and EN when its milestone lands (N-01, N-04 and N-06 in Figma). Must match
 * the `notifications.event` check in the database.
 */
export const EMAIL_EVENTS = [
  'test_email',
  'task_assigned',
  'task_due_soon',
  'task_overdue',
  'new_device',
  'unrecognised_sign_in',
  'log_voided',
] as const

export type EmailEvent = (typeof EMAIL_EVENTS)[number]

export function isEmailEvent(value: string): value is EmailEvent {
  return (EMAIL_EVENTS as readonly string[]).includes(value)
}

export { EMAIL_LOCALES, type EmailLocale } from './messages'
export { renderPush, type PushContext, type RenderedPush } from './push'
export { EmailTemplateError, renderEmail, type RenderContext, type RenderedEmail } from './render'
export type { NewDevicePayload } from './templates/new-device'
export { taskUrl, type TaskAlertPayload } from './templates/task-alert'
export type { TestEmailPayload } from './templates/test-email'
export type { UnrecognisedSignInPayload } from './templates/unrecognised-sign-in'
