# Floor model: templates, versioned fields and plans

How InoTooL describes the spinning floor's machines before any maintenance is logged. Built
across M3; this guide grows with each ticket (#55 templates and plans, #56 machines and guides, #59 sectors and areas).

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

## Sectors and areas (#59)

- **Working areas are shared:** «Fiação 1» (short code F1) is one row in `working_areas`. The code
  is unique and appears before machine names everywhere outside the tree («F1 · Lam1»).
- **`sector_areas`** lists which areas each sector has, in order, even before any machine exists
  («Penteadeiras · Fiação 1 · sem máquinas»). A machine's `(sector_id, working_area_id)` must be
  one of these pairs (foreign key), and an area with machines can't be unlinked from its sector.
- **`sectors.created_by`** feeds TL-09's «Criado hoje por N. Silva».

### Screens

| URL                                                                          | Screen                                                                                               |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `/sectors`                                                                   | TL-08: a card per sector with its health bar, counts, areas (one mark per machine) and «Abrir setor» |
| `/sectors?sector=<id>`                                                       | TL-09: one sector; an empty state until its first machine                                            |
| `?edit=new-sector`, `?edit=new-area`, `?edit=sector:<id>`, `?edit=area:<id>` | The Team Lead's forms in the right panel (a sheet below 1280 px)                                     |
| `/sectors?area=<id>`                                                         | The area's machines: still demo data until #64 (TD-026)                                              |

- **Data:** `features/floor/queries.ts` reads sectors, links, areas, active machines, templates and
  `machine_health()` in parallel with the person's own session, and joins them into
  `FloorSector[]` (`features/floor/types.ts`).
- **Writes:** `features/floor/actions.ts` (server actions) validate with Zod and write with the Team
  Lead's session; RLS refuses anyone else. Reordering swaps a row with its neighbour and renumbers
  positions 1…n. Renaming an area renames it in every sector that has it (the panel says so).
- **Who sees what:** everyone active sees TL-08/TL-09; only the Team Lead sees the actions and
  the panels (an `?edit=` link opened by anyone else shows nothing).
- **Not drawn yet:** the forms use the Team page's panel pattern (TD-025).

## Machines (#56)

- One row per physical machine: sector, working area, template, `is_active`, `position`.
- **Names repeat across areas** («Lam1» in F1 and in F2): `unique (working_area_id, name)`. Every
  list, email, push and PDF shows the area prefix, «F1 · Lam1». Never assume number sequences.
- **Template from the same sector:** `machine_templates` has `unique (id, sector_id)` and machines
  reference `(template_id, sector_id)`, so the database refuses a Contínuos template on a
  Laminadores machine.
- **`external_key`:** a stable, lowercase ID (generated as `m-` plus 12 hex characters when not
  given) for future MQTT topics (ADR-010). It doesn't change when a machine is renamed or moved.

## Guides and the `guides` bucket (#56)

- A guide belongs to a machine and has a PDF, a YouTube link, or both (`num_nonnulls >= 1`).
- **PDF:** stored in the private Storage bucket `guides` (PDF only, 25 MB, set on the bucket), at
  `{machine_id}/{uuid}.pdf`. The `storage_path` CHECK makes sure the file sits in its own
  machine's folder. Files are never public: the app creates short-lived signed URLs on the server
  (#63).
- **YouTube:** only `youtube.com/watch?v=` and `youtu.be/` links; the player uses
  `youtube-nocookie.com`, the only video host the CSP allows.
- **Storage policies:** everyone active can read guide files; only the Team Lead uploads,
  replaces or deletes, and uploads must go under an existing machine's folder.

## Tests

- `supabase/tests/database/100_templates_and_plans.test.sql`: reads and writes per role, version
  numbering and immutability, plan interval rules.
- `supabase/tests/database/140_sector_areas.test.sql`: linking per role, machines only in linked
  areas, no unlinking an area with machines.
- `apps/web/features/floor/types.test.ts` and `apps/web/e2e/floor.spec.ts`: counts, the `edit`
  parameter, and a Team Lead adding, renaming and reordering a sector and its area.
- `supabase/tests/database/110_machines_and_guides.test.sql`: names per area, template sector
  rule, generated key, guide content rules, bucket settings and Storage policies per role.
- `packages/validation/src/template-fields.test.ts`: every field type and each rule above.

## Extending

- A new field type: add it to `FIELD_TYPES` and the union, cover it in the test, then teach the
  editor preview and the log form to render it.
- Never edit a published version. Publish a new one.
