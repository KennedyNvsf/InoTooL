# Notifications

How InoTooL sends email (and, from M4, push). Ticket #24 built the foundation; the new-device and
«Não fui eu» emails (#25) and the task alerts (M4) build on it. Decisions: ADR-007, brief §11–12.

## The flow

```
domain event ──► enqueue_notification()        one row per event, recipient and channel
                     │                          (unique dedupe key: never sent twice)
                     ▼
              public.notifications  status queued
                     │
   after() in the same request ──┐     pg_cron every 5 min ──► private.trigger_dispatcher()
                                 ▼                                  │ (pg_net, only if rows are due)
                         runDispatcher() ◄── POST /api/notifications/dispatch  (Bearer DISPATCHER_SECRET)
                                 │
                 claim_notifications()          for update skip locked: each row to one caller
                                 │
            render (packages/emails) → delivery policy → provider (Resend)
                                 │
          complete_notification()  or  fail_notification(retry_at | null)
```

- **Enqueue** with `enqueueEmail()` (`features/notifications/server.ts`). It writes the row and
  schedules a dispatch with Next's `after()`, so the person never waits for Resend.
- **Backstop:** pg_cron calls the dispatcher every 5 minutes when something is due. It covers a
  failed immediate run, retries and anything enqueued from SQL.
- **Exactly once:**
  - The dedupe key stops the same event being queued twice.
  - The claim (`for update skip locked`) hands a row to only one dispatcher, even when the
    immediate run and the backstop overlap.
  - The notification id is sent as Resend's idempotency key, so a crash between sending and
    recording can't send it again within 24 hours.
  - A claim that is never completed (crashed function) is picked up again after a 5-minute
    lease; after 6 interrupted attempts it gives up and is marked failed.

## The outbox table

`public.notifications` stores the event, dedupe key, recipient, channel, payload (JSON), status
(`queued → sending → sent | failed`), attempts, next attempt, last error and provider message id.

- **Reading:** a person reads their own rows; the Team Lead reads all of them, for «Aviso não
  entregue» on a task (M4).
- **Writing:** nobody signed in writes. The functions (`enqueue_notification`,
  `claim_notifications`, `complete_notification`, `fail_notification`) are callable with the
  secret key only. pgTAP: `supabase/tests/database/040_notifications.test.sql`.

## Retries (`features/notifications/retry.ts`)

| Failure      | Examples                                                         | What happens                                               |
| ------------ | ---------------------------------------------------------------- | ---------------------------------------------------------- |
| Permanent    | bad payload, no template, address refused, deactivated recipient | failed now («Aviso não entregue»)                          |
| Transient    | Resend 5xx, network, wrong or missing API key                    | retry after 1, 5, 15, 60, 180 min; failed after 6 attempts |
| Rate limited | more than 2 requests a second                                    | retry in 1 min, up to 6 attempts                           |
| Quota        | Resend Free's 100 a day used up                                  | retry every hour until it frees; never dropped             |

## Who receives it (`features/notifications/delivery.ts`)

Fail-closed, enforced in code as well as by Resend:

- **Real recipients** only when `EMAIL_DELIVERY=live` **and** `VERCEL_ENV=production`.
- **Everywhere else**, every email goes to `EMAIL_TEST_INBOX`. Until the `inovafil.pt` DNS that
  is the NortBrand test inbox. The subject shows the real recipient, e.g.
  `[Teste → ana@inovafil.pt] Email de teste do InoTooL`.
- **No test inbox set:** nothing is sent. The row retries, so it goes once the variable is set.

## Templates (`packages/emails`)

React Email, from Figma N-01 `71:15`:

- **Base layout** (`EmailLayout`): header with the logo, body (overline, heading, intro, content),
  and a footer with why the person gets the email and the sender.
- **Building blocks:** `DetailList` (Figma Detail row `35:651`), `EmailButton` (Button / Primary,
  44 px) and `EmailNote`.
- **Values:** colours, radii and type are in `tokens.ts`, copied from Figma because mail apps
  don't support CSS variables.
- **Copy:** PT and EN in `messages.ts`.
- **Templates so far:** `test_email`; `new_device` (N-04 `172:27`) and `unrecognised_sign_in`
  (N-06 `172:74`) from #25 (flow in `docs/guides/auth.md`); `task_assigned` (N-01 `71:15`),
  `task_due_soon` and `task_overdue` from #95 (one template, `templates/task-alert.tsx`). N-04 can't be turned off, so its
  footer says so instead of pointing to the notification settings.
- **Rendering:** `renderEmail(event, payload, context)` validates the payload with the template's
  Zod schema and returns the subject, HTML and plain text.

### Adding an email

1. Add the event to `EMAIL_EVENTS` (`packages/emails/src/index.ts`) and to the
   `notifications.event` check (a migration).
2. Add a template in `packages/emails/src/templates/` with its payload schema, and its PT and EN
   copy in `messages.ts`.
3. Handle the event in `renderEmail`; the `switch` won't compile until you do.
4. Test it in `render.test.ts` (PT and EN).
5. Call `enqueueEmail({ event, dedupeKey, recipientId, payload })` where the event happens,
   with a dedupe key that names the event (e.g. `new_device:<session id>`).

## Task emails (#95)

Written by the database, not the app: a trigger on `public.tasks` (`private.tasks_notify`,
migration `20261223100000_task_notifications.sql`) enqueues them in the same transaction as the
change, whoever makes it (TL-04 assignment in M5, the 15-minute recompute, the 06:00 sweep).

| Event           | When                                                                     | To                                                 | Dedupe key                      |
| --------------- | ------------------------------------------------------------------------ | -------------------------------------------------- | ------------------------------- |
| `task_assigned` | An open task gets a new assignee (not when someone assigns themselves)   | The assignee                                       | `task_assigned:<task>:<person>` |
| `task_due_soon` | An open task enters «a vencer», or reaches «due» straight from scheduled | The assignee                                       | `task_due_soon:<task>`          |
| `task_overdue`  | It becomes «em atraso»                                                   | The assignee, and a copy to every active Team Lead | `task_overdue:<task>`           |

- **Unassigned tasks** send no due-soon email and only the Team Lead copy when overdue. The
  técnicos with sector access see them in «No meu setor», and emailing everyone would pass the
  daily cap (brief §24). To confirm with the client (TD-037).
- **Who is skipped:** deactivated people and anyone with `notification_prefs.email_enabled =
false` (the N-01 footer points to Perfil → Notificações).
- **Payload** (`private.task_email_payload`): task id, title (the plan's name), «F2 · Cont4»,
  interval days and hours, deadline date and hours, and who assigned it. The template validates
  it with Zod; the button opens `/my-tasks?panel=task&task=<id>`.
- **Sending:** the rows are written by SQL, so the pg_cron backstop sends them within 5 minutes.

## Web push (#96)

```
profile / AC-06 switch ──► Notification.requestPermission()
        │                   PushManager.subscribe(VAPID public key)
        ▼
save_push_subscription()     push_subscriptions row (one per browser endpoint),
                             notification_prefs.push_enabled = true
        ...
task event ──► notify_task() ──► email row (if email on) + push row (if push on and a device)
                                         │
                     dispatcher ──► renderPush() ──► web-push (VAPID) ──► each device
                                         │                 404/410: device removed
                                         ▼
                     service worker «push»: showNotification(title, body, tag)
                     «notificationclick»: focus an open InoTooL window on the task, or open one
```

- **Who can turn it on:** anyone, on a personal device. The card is hidden when this browser
  signed in as a shared device (brief §11), because alerts would reach whoever holds it.
- **Support states** (`push-support.ts`): iPhone and iPad need InoTooL added to the home
  screen first (iOS 16.4+); a browser without push says email still arrives; a blocked
  permission says how to allow it. In `next dev` there's no service worker, so the card shows
  «not supported».
- **One device, one owner:** subscribing takes the endpoint over, so a device passed to someone
  else stops getting the first person's alerts. Turning push off removes this device; push stays
  on for the person while another device of theirs is subscribed.
- **Copy:** N-03's text (the WhatsApp templates, push since R1) in `packages/emails/src/push.ts`,
  title = the event. The tag (`<event>:<task>`) makes a newer alert for the same task replace the
  older one on the device.
- **Delivery:** `deliverPush` sends to every device and completes when at least one took it.
  Devices the push service reports gone (404/410) are deleted; no device left means failed for
  good. Push doesn't count against the email cap. TTL is 24 hours.
- **Safety:** the payload is encrypted for the device's keys; the private VAPID key is
  server-only; a tap only ever opens a page of this app (`pushTarget`).
- **Keys:** generate once per environment with `npx web-push generate-vapid-keys`, then set
  `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (`mailto:` address).
  Changing the keys invalidates every subscription, so people turn push on again.

## The daily cap

Resend Free sends 100 emails a day. Before sending, the dispatcher counts the emails sent since
00:00 Lisbon. At 100 it doesn't call Resend: it holds each email until 00:05 Lisbon the next day
(`nextEmailDay`). At 80 it logs `[notifications] N emails sent today (cap 100)` once per run.
The dispatcher route returns the count (`sentToday`) and how many were held (`deferred`), so the
number can be checked from the logs or by calling the route.

## Setting up an environment

These are done by the lead, once per environment. They need approval (secrets, remote changes).

1. **Resend key.** In the lead's Resend account, create a key with **Sending access** only. Set
   it as `RESEND_API_KEY` (encrypted) in Vercel for that environment, along with:
   - `EMAIL_FROM`: a sender on a domain verified in Resend;
   - `EMAIL_TEST_INBOX`: the NortBrand test inbox;
   - **not** `EMAIL_DELIVERY` (until launch).
2. **Vercel protection bypass** (previews are protected). In Vercel, create a Protection Bypass
   for Automation secret, so pg_net can reach the dispatcher.
3. **Supabase Vault.** In the SQL editor of that Supabase project:

   ```sql
   select vault.create_secret('https://<deployment>/api/notifications/dispatch', 'dispatcher_url');
   select vault.create_secret('<DISPATCHER_SECRET from Vercel>', 'dispatcher_secret');
   select vault.create_secret('<bypass secret>', 'vercel_protection_bypass');  -- protected previews only
   ```

   Until these exist, the backstop does nothing; emails still go out through the immediate
   dispatch.

4. **Check the chain:**

   ```bash
   INOTOOL_SUPABASE_URL=https://<ref>.supabase.co INOTOOL_SUPABASE_SECRET_KEY=sb_secret_... \
   pnpm --filter @inotool/web email:test --email <a person with a profile>
   ```

   The test email reaches the test inbox within 5 minutes (through the backstop).

## Volumes

Resend Free allows 3,000 emails a month and 100 a day. With about 20 técnicos, a busy day can
approach 100 (brief §24). The dispatcher holds emails at 100 until the next day (see «The daily
cap»); a quota refusal from Resend still retries hourly instead of being dropped. The plan is
reviewed on 15 January 2027.
