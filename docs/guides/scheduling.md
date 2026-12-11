# Scheduling: tasks, due states and machine health

How InoTooL decides when maintenance is due (ticket #57, brief §4, §9). The database is the
source of truth; `packages/domain/src/scheduling.ts` mirrors the same rules for screens and
unit tests. If you change one, change the other and both test files.

## One open task per machine and plan

Every active machine gets one open task for each active plan of its template. A task is a
cycle: it starts at the last maintenance (or when the machine or plan was added) and closes
when a log is saved (M4), which opens the next cycle from the log's recorded time and hours.

```
machine added ─┐
plan added ────┼─► open_cycle ─► schedule_task ─► status
plan reactivated┘        ▲                │
                         │                ▼
                complete_task ◄── log saved (M4)
```

A partial unique index (`tasks_one_open_per_machine_plan`) guarantees one open task per pair.

## Due and warning points

| Plan by | Due                                                           | «A vencer» from                               |
| ------- | ------------------------------------------------------------- | --------------------------------------------- |
| Days    | 00:00 Lisbon on (cycle start's Lisbon date + `interval_days`) | 00:00 Lisbon, `warn_days` before the due date |
| Hours   | machine reaches `cycle_start_hours + interval_hours`          | `warn_hours` before that                      |
| Both    | whichever comes first                                         | whichever warning comes first                 |

- Day maths uses the **Lisbon date**, not UTC: a cycle started at 23:30 UTC on 1 July is
  already 2 July in Lisbon. Postgres (`at time zone 'Europe/Lisbon'`) and `Intl` in the domain
  package both handle DST.
- Hour-based tasks need the machine's hours. Until the machine's first reading `due_hours` stays
  empty; the first reading after a cycle starts becomes its starting hours.

## Statuses

`scheduled → due_soon → due → overdue`, then `done` (log saved) or `cancelled` (plan or machine
deactivated). The open status is a pure function of time and hours (`private.task_status`):

1. **Overdue** from **06:00 Lisbon the morning after** the task fell due.
2. **Due** from the moment it falls due (00:00 on the due day, or when the hours were reached;
   `hours_reached_at` keeps that moment).
3. **A vencer** inside either warning window.
4. **Scheduled** otherwise.

## What keeps tasks in step

| Change                                       | Effect                                                                                                         |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Machine added or reactivated                 | Opens a cycle (from now) for each active plan; `create_machine` (#62) may start each from its last maintenance |
| Machine deactivated, or its template changed | Cancels its open tasks (and opens the new template's)                                                          |
| Plan added or reactivated                    | Opens a cycle for each active machine on the template                                                          |
| Plan interval or warning changed             | Recalculates every open task from its own cycle start, i.e. each machine's last maintenance                    |
| Plan deactivated («remover plano»)           | Cancels its open tasks; done tasks and logs stay                                                               |
| Plan moved to another template               | Refused                                                                                                        |

Plans and machines with tasks can't be deleted (`on delete restrict`): removing means
deactivating, so history stays.

## Jobs

- `refresh-task-states`, every 15 minutes: `private.refresh_task_states()` recomputes every open
  task (and picks up new hours).
- `overdue-sweep`, at 05:00 and 06:00 UTC: pg_cron runs in UTC and 06:00 Lisbon is 05:00 UTC in
  summer, 06:00 in winter. The refresh is idempotent, so the extra run changes nothing.

Due-soon and overdue **notifications** are added in M4 with their email templates; tasks get
assignees with TL-04.

## Operating-hour readings (#58)

`hour_readings` is **append-only** (a trigger refuses update and delete, even for the owner role).
The machine's current hours are its latest reading by `read_at`.

- **Recording:** `public.record_hours_reading(machine_id, reading, read_at default now())`. The
  Team Lead on any machine; a técnico on machines in granted sectors or with a task assigned to
  them; Consulta never (brief §3). `read_at` can't be more than 5 minutes in the future.
- **Lower readings:** a manual reading below the latest reading at or before its `read_at` is
  rejected with `hours_below_previous`. The same value again is fine.
- **MQTT (phase 2):** `source = 'mqtt'` rows carry the message's `external_id`, unique, so a
  repeated message counts once. The machine's stable `external_key` names the topic.
- **Deadlines move:** every new reading recalculates the machine's open tasks. «Hours reached» is
  dated from the earliest reading in the cycle at or above the target, so an offline reading that
  arrives late still starts the overdue clock at the right moment.
- The log form (M4) records its hours through the same table, with `log_id` set.

## Machine health

`public.machine_health(machine_ids uuid[] default null)` returns per machine the worst open
state: **Em atraso** (overdue) > **A vencer** (due or due soon) > **Em dia** (open tasks, none
due) > **Sem plano** (no open task), plus the open task count and the next day-based due date.
It's a `security definer` function, not a view: everyone active reads health (brief §3),
including técnicos who can't read the tasks of sectors they don't have.

## Who reads tasks

| Técnico        | Técnico + sector               | Team Lead | Consulta | Deactivated |
| -------------- | ------------------------------ | --------- | -------- | ----------- |
| Own (assigned) | + all tasks in granted sectors | All       | All      | None        |

Nobody writes tasks directly: only the functions and triggers above do.

## Tests

- `packages/domain/src/scheduling.test.ts`: Lisbon dates and DST, days, hours, both.
- `supabase/tests/database/120_scheduling.test.sql`: the same rules in SQL, cycles, plan and
  machine changes, RLS and health.
- `supabase/tests/database/130_hour_readings.test.sql`: who records, lower and future readings,
  append-only, MQTT dedupe, and hour-based tasks moving with readings.
