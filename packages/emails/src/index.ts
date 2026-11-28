/**
 * Notification events that send email (brief §11, ADR-007). Each event gets a React Email
 * template in PT and EN when its milestone lands (N-01, N-04 and N-06 in Figma).
 */
export const EMAIL_EVENTS = [
  'task_assigned',
  'task_due_soon',
  'task_overdue',
  'new_device',
  'unrecognised_sign_in',
  'log_voided',
] as const

export type EmailEvent = (typeof EMAIL_EVENTS)[number]
