# Logging and sync

The técnico's maintenance log, from the database up: how a log is saved, how it closes its
task, the offline conflict rule, and corrections. The sync endpoint, the log form and the
offline queue extend this guide in their tickets (#88, #91, #92).

## The data (ticket #87)

Migration `20261221100000_maintenance_logs.sql`.

- **`maintenance_logs`**: one row per log. Its `id` is generated on the device and is the
  idempotency key (ADR-008). It keeps the task, machine and plan, the **template version** it
  was filled in (ADR-009: a later change to the model's fields never touches saved logs), the
  field `values` (a JSON object keyed by field id), notes, the counter reading, the duration,
  `recorded_at` (when the work was done, device time) and `received_at` (when the server got
  it), the author and their app session. `is_extra` marks an offline conflict; `voided_*` is
  for the Team Lead's void (M5).
- **`log_revisions`**: one row per correction, with the previous values, notes and duration,
  the author and a required reason (3–500 characters).
- The links left open by M3 are now foreign keys: `tasks.done_log_id` and `hour_readings.log_id`.

## Saving a log: `submit_log`

`public.submit_log(id, task_id, template_version_id, values, recorded_at, notes?, hours?,
duration_minutes?, app_session_id?)` returns `(log_id, outcome, next_task_id)`. One
transaction (ADR-003):

1. **Same id again** → `duplicate`, nothing changes. Another author reusing the id → 23505.
2. **Lock the task**; unknown → P0002.
3. **Permission** (brief §3, `private.can_log_task`): Team Lead any task; técnico tasks
   assigned to them or in a granted sector; Consulta never → 42501.
4. **Rules**: the template version must belong to the machine's model (22023
   `template_version_mismatch`); `values` must be an object; `recorded_at` at most 5 minutes in
   the future (22007).
5. **Insert the log**, then the **counter reading** if one was given, under the usual rule: a
   reading below the latest earlier one is refused (23514) and the whole log with it.
6. **Task still open** → `complete_task` closes it with this log and opens the next cycle from
   `recorded_at` and the logged hours → `saved`, with the new task's id.
   **Task already closed** (another device got there first) → the log is kept with
   `is_extra = true` for Team Lead review and opens nothing → `extra`.

Field values are validated against the template version in the sync endpoint (#88) with the
same Zod schema the form uses; the database checks the shape and the rules that need data.

## Correcting a log: `correct_log`

`public.correct_log(log_id, values, reason, notes?, duration_minutes?)`: values, notes and
duration only. The date and the counter reading drive the schedule, so they aren't corrected
here; a void and a new log do that (M5). Who (brief §3, `private.can_correct_log`): Team Lead
any log; técnico their own log within 24 h of `received_at`, or any log in a granted sector;
never a voided log. The previous values go to `log_revisions` with the reason.

## Who reads logs

Like tasks: Team Lead and Consulta all; a técnico their own logs and logs in granted sectors.
Revisions follow their log. Nobody writes the tables directly; only the two functions do.

A machine with any log has history (`private.machine_has_history`): it can be archived, not
deleted (#79).

## The sync endpoint (#88)

`POST /api/sync/logs` (`app/api/sync/logs/route.ts`) is the only way a log reaches the server,
online or offline (ADR-008). The device sends a batch from its queue:

```json
{
  "logs": [
    {
      "id": "<uuid from the device>",
      "taskId": "…",
      "templateVersionId": "…",
      "values": { "fusos-lubrificados": true, "leitura-do-contador": 39912 },
      "notes": "…",
      "durationMinutes": 45,
      "recordedAt": "2027-01-05T09:40:00+00:00"
    }
  ]
}
```

1. **Guards:** same-origin JSON only (an `Origin` whose host isn't the request's host → 403,
   `lib/security/same-origin.ts`; not `request.url`, whose host can differ behind the server, #98;
   not JSON → 415), at most
   512 KB, a signed-in person (401 otherwise), the batch shape (`syncBatchSchema` in
   `@inotool/validation`, at most 50 logs).
2. **Order:** logs are applied one by one in the order the work was done (`recordedAt`; ties
   keep the device's order), so a later cycle never closes before an earlier one.
3. **Values:** each log's values are checked against its template version with
   `checkLogValues` from `@inotool/domain`, the same rules the form uses: required checks
   ticked, numbers within limits and decimals, options from the list, real dates. Unknown keys
   are dropped. The counter reading is the value of the field marked «atualiza as horas»
   (`hoursFromLogValues`).
4. **Save:** `submit_log` with the person's own session and their app session (from the
   cookie, if valid).

**Response** — one result per log, in applied order:

| `status`                                                 | Meaning                                        | The device               |
| -------------------------------------------------------- | ---------------------------------------------- | ------------------------ |
| `saved`                                                  | Closed the task; `nextTaskId` is the new cycle | Drop it from the queue   |
| `duplicate`                                              | Already saved earlier                          | Drop it                  |
| `extra`                                                  | The task was already closed: kept for review   | Drop it; show the notice |
| `invalid`                                                | Field errors (`errors` by field id)            | Keep; ask the técnico    |
| `forbidden`, `notFound`, `hoursBelowPrevious`, `idTaken` | Refused by the rules                           | Keep; show why           |
| `retry`                                                  | Server trouble                                 | Try again later          |

A failed log never stops the ones after it.

## As minhas tarefas (#89)

The técnico's starting point (`/my-tasks`; Figma TC-02 phone, TC-07 tablet, TC-08 laptop, TC-09
empty, TC-10 loading). `getMyTasks` (`features/tasks/queries.ts`) reads open tasks with the
person's own session, so RLS already limits them to their own and their granted sectors'
tasks; the grouping happens on the server:

- **Para hoje:** assigned to them and due or overdue, or due on today's date or earlier (Lisbon).
- **Próximos dias:** the rest assigned to them, soonest first (date, then hours left).
- **No setor …:** due soon, due or overdue in a granted sector and not assigned to them, with
  the hint «Pode registar estas tarefas porque tem acesso ao setor». Scheduled cycles further
  out stay off the list so a sector never floods it.
- **Concluídas · semana:** their logs since Monday (Lisbon), from the sidebar filter.

Each task is a card on phones and a row from tablets (the list's own width decides). Another
person's name shows only to the Team Lead; a técnico sees «Atribuída» (profiles RLS). Filters
live in the URL (`?group=today | upcoming | sector | done`). Until the task screen (#90), a
task opens its machine's panel on Setores. Preview without Supabase: `/dev/my-tasks`
(`?empty=1`, `?group=`).

## The task panel (#90)

A task opens in the right panel on «As minhas tarefas» (`?panel=task&task=<id>`; Figma TC-03,
and the tablet panel in TC-07): a sheet below 1280 px, docked or floating above. The panel URL
helpers (`features/shell/panel-url.ts`) now carry `machine` or `task`, so a link, an email or a
push notification can open either.

`getTaskDetail` reads the task with the person's own session (RLS decides; nothing shows
otherwise), its machine and model, the plan's interval, the latest reading, the last
maintenance on this machine and plan the reader may see, and the plan's guides (#63). The panel
shows the status and deadline, the details and the guides as cards (each opens the Guias
panel). The footer has «Ver guia» (the plan's first guide) and «Registar manutenção» for whoever
may log it (same rule as `submit_log`). The form itself arrives with #91; until then the button
is disabled.

Not yet: «Atribuída por» and the machine's notes (M5, TD-034).

## The log form and done state (#91)

The task panel has three steps in the URL (`&step=log`, `&step=done&log=<id>`); closing the
panel clears them with the panel (`panel-url.ts`).

**Form (TC-05, `features/tasks/log-form.tsx`, a client island).** Built from the task's
template version (the latest when the form opens; the log keeps that version, ADR-009):
«Verificação» for the check fields, «Valores» for the rest (choice as a select, date as a
date input, the counter with its gauge and «Anterior: 36 992 h a 23/07 (+1 420 h)» as the
técnico types), then the fixed Data (today, never later), Duração (minutes, optional) and Notas.
«Guardar registo» sits in the panel's action bar and submits the form through the `form`
attribute.

On submit the form runs `checkLogValues` (the same rules as the endpoint), marks every field in
error with an icon and text, and moves focus to the first. It then posts one log to
`/api/sync/logs`. The log id is created once per form, so «Tentar de novo» after a dropped
connection can never save twice. Results: `saved`, `duplicate` and `extra` go to the done step
(an extra log says the task was already done and the Team Lead will review it); field errors and
«abaixo da última leitura» go back to the fields; anything else shows a banner. Since #92
the form saves through the offline queue (below).

**Done (TC-06, `LogDoneBody`).** «Manutenção registada» with the machine's next deadline (date
and hours, from the cycle the log opened), the new status, and the log as saved: author and
time, counter, duration, «4 de 4 itens», the other values with their units, notes. The footer
returns to the list or opens the next task. «Corrigir» comes with TC-14 (#94).

## The offline queue (#92)

Every log, online or offline, goes through one IndexedDB queue (`features/logs/queue.ts`, with
`idb`) before it is sent (ADR-008, brief §10). The rules are pure functions in
`queue-logic.ts`, unit tested:

- `nextBatch`: this person's pending logs, oldest `recordedAt` first, at most 50 per request.
- `sortResults`: `saved`, `duplicate` and `extra` leave the device (`extra` is also an offline
  conflict); `retry` stays pending; `invalid`, `forbidden`, `notFound`, `hoursBelowPrevious`
  and `idTaken` stay, marked failed with the reason, because the técnico must act.
- `queueStatus`: the counter for this person, and `stale` once a pending log is over 12 h old.

Each entry keeps its `authorId`. On a shared tablet the queue holds several people's logs, and
only the author's own session sends them, so nobody's log is ever sent under someone else's
name.

**Sending.** `flushQueue(authorId)` runs one send at a time (a second call joins the first) and
loops until the queue is empty or a request fails. `SyncEngine`, mounted once in the app layout,
calls it when the app opens, on `online`, when the tab becomes visible, and every 30 s while
anything is pending. There's no Background Sync, because iOS has none. After a background send
it refreshes the page data, and each conflict shows a toast saying the Team Lead will review it.

**The form.** «Guardar registo» puts the log in the queue, then flushes. If the server answers
for this log, the form behaves as in #91; a refusal is taken back off the queue so the técnico
fixes it in the form. If nothing came back, the log stays queued and the panel shows TC-11
(`QueuedLogDone`) from what was typed, with no page load: pages are never cached (#9), so
offline the técnico stays in the open panel. The footer switches to «Tarefas» through a small
store (`markQueued`), because it renders apart from the form.

**The counter.** `SyncBanner` sits under «Sem ligação» at the top of the content: «N registos por
enviar», a warning after 12 h, or «N registos não foram aceites». Gaps against Figma are in
TD-035.

## Correcting a log (#94, TC-14)

**Where it starts.** The done state (TC-06) shows «Corrigir» next to the «Registo» heading when
this person may still correct the log. The panel URL gains `step=correct&log=<id>`; the same
`withoutPanel` clears it.

**Who.** `correctionRight` (`packages/domain/src/log-correction.ts`) mirrors
`private.can_correct_log`: Team Lead always; a técnico with access to the sector always; the
author within 24 h of `received_at` (it returns that deadline, shown as «Pode corrigir até
22/10 às 09:12»); never a voided log, never Consulta. It only shapes the screen:
`getLogCorrectionDraft` returns null when it says no, and the database checks again on save.

**The form** (`features/tasks/correct-log-form.tsx`) starts from the log as saved, from the
fields of the template version it was saved with (ADR-009). The reason is required (3
characters, as in the function) and gets focus first when missing. A value that no longer
matches shows what it was («Antes: 250»). The counter reading and the date are shown but locked,
because they drive the schedule; this differs from Figma, which draws them editable (TD-036).

**Saving.** `correctLogAction` (`features/tasks/correct-actions.ts`) validates the input with Zod,
loads the log's template fields, puts back the saved counter value whatever the client sent,
runs `checkLogValues` and calls `correct_log` with the person's own session. Errors map to
messages: forbidden (the 24 h window closed meanwhile), not found, reason, field errors (shown
under each field, with focus on the first). On success: toast «Registo corrigido» and back to the
done state, which reads the corrected values.

**Online only.** A correction isn't queued on the device like a log (ADR-008 is for logs): if
the action can't reach the server, a banner says so and nothing changes (TD-036).

**Extending.** A revision history (M5) reads `log_revisions`; a correction from the
machine's history only needs a link to the same `step=correct` URL.

## Voiding a log and the review list (#112)

Migration `20261224110000_void_and_review.sql`. Screens: TL-14/16 (#116), TL-15 (#117).

**`void_log(log, reason)`**, Team Lead only, reason 3–500 characters (`22023 reason_required`). The
log stays, with `voided_at`, `voided_by` and `void_reason`; voiding twice does nothing. Then:

| The voided log…                                                    | What happens                                                                                                                                                                                            |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| closed its task, and another valid log exists on it (an extra log) | That log, the first to reach the server, becomes the closing one (`is_extra` off); the next cycle, if still open, restarts from it                                                                      |
| closed its task, and no other valid log exists                     | The task reopens with its previous deadline (`schedule_task`); the cycle it opened is cancelled. Refused with `55000 next_cycle_has_logs` if that cycle is done or has a valid log: void that one first |
| was an extra log                                                   | Only the log changes                                                                                                                                                                                    |

The cycle a log opened is found by its start: `complete_task` starts it at the closing log's
`recorded_at`.

**Its counter reading stops counting.** `hour_readings.voided_at` is set (the append-only trigger
allows exactly that, inside `void_log`), and every rule and query skips voided readings: the
below-previous check, `current_machine_hours`, «hours reached» in `schedule_task`, and the app's
four reads. The machine's open tasks are recomputed.

**The author is told** (`log_voided`, email and push if on; R7 not drawn, TD-040), unless they
voided it themselves. Payload: the task, machine, when it was logged, the reason and who voided it.

**Review (`logs_to_review`)**: a view with the reader's own RLS listing logs that aren't voided or
reviewed and are either extra logs (`reason = 'extra'`) or made in a session disputed with «Não
fui eu» (`reason = 'not_me'`: the session the used `not_me_links` row was sent for). A log leaves
the list when a Team Lead marks it (`mark_log_reviewed`), corrects it (`correct_log` sets
`reviewed_at` for a Team Lead) or voids it.

## Tests

- `supabase/tests/database/220_void_and_review.test.sql`: who voids, the reason, the task
  reopened with its deadline and its next cycle cancelled, the reading ignored, the author told
  once, an extra log taking over, a logged next cycle blocking, and the review list.

- `features/tasks/types.test.ts`: the «Para hoje» rule, ordering, health and the Monday of the
  Lisbon week.
- `features/logs/sync-server.test.ts`: order, the hours field and session, invalid values
  without a database call, and each refusal mapped to its status.
- `packages/domain/src/log-values.test.ts`: every field type's rules.
- `packages/domain/src/log-correction.test.ts`: who may correct, and the 24 h window.
- `supabase/tests/database/180_maintenance_logs.test.sql`: roles and sectors, unknown task,
  future date, counter below the latest, saved log closing the task and opening the next cycle
  from the logged hours, the reading stored with the log, idempotency, the extra log on a closed
  task, template version of another model, reads per role, and corrections (roles, reason, values
  kept in the revision).
