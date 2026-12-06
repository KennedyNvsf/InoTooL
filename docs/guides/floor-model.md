# Floor model: templates, versioned fields and plans

How InoTooL describes the spinning floor's machines before any maintenance is logged. Built
across M3; this guide grows with each ticket (#55 templates and plans first).

## The pieces

```
sectors ─┬─ machine_templates (one per machine model in a sector)
         │     ├─ template_versions (the log fields, numbered 1, 2, 3 …)
         │     └─ plans (how often maintenance is due)
         └─ machines (#56) ── tasks (#57) ── maintenance_logs (M4)
```

- **Template:** a machine model inside a sector, e.g. «Contínuo · Zinser 351» in Contínuos. The
  name is unique per sector, so two sectors can each have their own «Lamiadora · Modelo X».
- **Template version:** the list of fields a técnico fills in when logging. Each change the Team
  Lead saves publishes a new version; old versions never change. A log stores the version it was
  written with (ADR-009), so removing a field later does not touch saved logs.
- **Plan:** a named maintenance cycle on a template, by calendar days, by operating hours, or both
  (whichever comes first). Each interval has its own warning window: «90 days, warn 7 days
  before» and «2000 h, warn 150 h before».

## Fields (shared Zod schema)

`packages/validation/src/template-fields.ts` defines what a field is, used by the template
editor (#60), the server action that publishes a version, and the log form (M4):

| Type       | Notes                                                                |
| ---------- | -------------------------------------------------------------------- |
| `check`    | Done / not done                                                      |
| `number`   | Optional unit, min, max; `updatesHours` makes it the machine's hours |
| `text`     | Free notes                                                           |
| `date`     | A date                                                               |
| `duration` | Time spent, entered as hours and minutes                             |

Every field has a stable `id` (lowercase, kept across versions so history lines up), a label
and `required`. Rules: at least one field, ids unique, and at most one field updates the hours.
The database only checks that `fields` is a JSON array; the shape is checked by Zod on the
server before `publish_template_version` is called.

## Who can do what

|                                      | Técnico | Consulta | Team Lead | Deactivated |
| ------------------------------------ | ------- | -------- | --------- | ----------- |
| Read templates, versions, plans      | Yes     | Yes      | Yes       | No          |
| Create or change templates and plans | No      | No       | Yes       | No          |
| Publish a new field version          | No      | No       | Yes       | No          |

Everyone active can read, because the log form is built from these tables. Templates and plans
are written directly by the Team Lead under RLS. Versions can't be inserted or updated directly
at all; the only way in is `publish_template_version(template_id, fields)`, a `security definer`
function that checks the caller is an active Team Lead, locks the template row and takes the
next number, so two saves at once can't both become version 3.

## Plan rules in the database

- At least one interval (`interval_days` or `interval_hours`).
- A warning belongs to its interval and is shorter than it: `warn_days` needs `interval_days`
  and must be below it; the same for hours.
- `is_active` and `position` let the Team Lead pause and order plans. Removing a plan cancels its
  open tasks; that rule lives with the scheduling engine (#57).

## Tests

- `supabase/tests/database/100_templates_and_plans.test.sql`: reads and writes per role, version
  numbering and immutability, plan interval rules.
- `packages/validation/src/template-fields.test.ts`: every field type and each rule above.

## Extending

- A new field type: add it to `FIELD_TYPES` and the union, cover it in the test, then teach the
  editor preview and the log form to render it.
- Never edit a published version. Publish a new one.
