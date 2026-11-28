# ADR-007 — Notifications through an outbox

Status: accepted · 28 November 2026 · brief §11, §12

## Context

Técnicos and Team Leads need to know about task assignments, tasks due soon, overdue tasks,
new devices, unrecognised sign-ins and voided logs. Email is always on; web push is optional
per device. WhatsApp moved to phase 2.

## Decision

A domain event writes a row to a `notifications` outbox, with a unique key per dedupe key,
recipient and channel. A dispatcher Route Handler (Node runtime) sends queued rows through
providers: Resend for email and `web-push` (VAPID) for push. `pg_net` calls it from `pg_cron`
every 5 minutes and right after an assignment, signed with `DISPATCHER_SECRET`. Delivery status
is stored. A failure shows "Aviso não entregue" on the task.

## Alternatives

- **Sending inline in the Server Action:** a slow or failing provider would block the técnico
  and lose messages.
- **Supabase Edge Functions:** they would split templates and i18n away from the app.

## Reasoning

Retries, dedupe and audit come from one table. WhatsApp becomes one more provider.

## Consequences

- Resend Free allows 100 emails a day. Monitor the daily cap and upgrade on a peak day.
- Until the `inovafil.pt` DNS is live, email goes only to the NortBrand test inbox (TD-005).
