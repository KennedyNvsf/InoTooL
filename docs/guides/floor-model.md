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

| Type     | Notes                                                                      |
| -------- | -------------------------------------------------------------------------- |
| `check`  | Verificação: done / not done                                               |
| `number` | Optional unit, decimals (0–3), min, max; `updatesHours` makes it the hours |
| `text`   | Free notes                                                                 |
| `choice` | Escolha: one answer from 2–20 distinct options the Team Lead writes        |
| `date`   | A date                                                                     |

Date, duration, técnico and machine are **fixed fields** on every log (TL-05 «Campos fixos»),
not template fields.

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
| `/sectors?sector=<id>&area=<id>`                                             | The area's machines (#64)                                                                            |

- **Data:** `features/floor/queries.ts` reads sectors, links, areas, active machines, templates and
  `machine_health()` in parallel with the person's own session, and joins them into
  `FloorSector[]` (`features/floor/types.ts`).
- **Writes:** `features/floor/actions.ts` (server actions) validate with Zod and write with the Team
  Lead's session; RLS refuses anyone else. Reordering swaps a row with its neighbour and renumbers
  positions 1…n. Renaming an area renames it in every sector that has it (the panel says so).
- **Who sees what:** everyone active sees TL-08/TL-09; only the Team Lead sees the actions and
  the panels (an `?edit=` link opened by anyone else shows nothing).
- **Not drawn yet:** the forms use the Team page's panel pattern (TD-025).

## Machine models (#60)

Definições › Modelos de máquina is where the Team Lead decides what técnicos record. The rail's
gear (bottom, T-01 88:1722) opens `/settings`, which goes straight to `/settings/models`.

### Screens

| URL                                | Screen                                                                     |
| ---------------------------------- | -------------------------------------------------------------------------- |
| `/settings/models`                 | TL-05: the first model (or the empty state before any model)               |
| `?model=<id>`                      | TL-05 for that model: log fields, plans and machines in tabs               |
| `?model=<id>&field=<field id>`     | The field editor in the right panel, with «Como o técnico vê»              |
| `?model=<id>&field=new`            | A new field                                                                |
| `?edit=new-model`                  | «Adicionar modelo» (not drawn in Figma, TD-027)                            |
| «Remover campo» in the field panel | TL-11: the confirmation, with the hours impact when the field updates them |

On desktop the settings sidebar (`features/models/settings-sidebar.tsx`) lists the sections and
every model; below 1280 px a model picker sits above the header instead.

### How a change becomes a version

1. The panel holds a draft (`model-panels.tsx`); the preview is built from the draft with the
   same `TemplateField` type the log form will read (`field-preview.tsx`).
2. «Guardar campo» calls `saveFieldAction(templateId, expectedVersion, input)`. The action reads
   the latest version, refuses with «stale» if someone published since the page loaded, applies
   the change with the pure helpers in `features/models/types.ts` (`upsertField`, `removeField`,
   `orderFields`), validates the whole list with `templateFieldsSchema`, and publishes it through
   `publish_template_version` (Team Lead check and numbering in one transaction).
3. New fields get a stable id from their label (`fieldIdFrom`: «Nível de óleo» → `nivel-de-oleo`);
   an edited field keeps its id, so history lines up across versions.
4. Turning on «Atualiza as horas da máquina» turns it off on any other field of the model (only
   one field may update the hours).
5. Removing a field publishes a version without it (TL-11). A model keeps at least one field once
   it has one. Logs keep the version they were saved with (ADR-009), so nothing saved changes.
6. Reordering (drag, or Alt + ↑/↓ on the grip) shows the new order at once and publishes it; a
   failure puts the old order back. Touch can't drag yet (TD-028).

«Duplicar» copies the latest fields and the active plans into «<name> (cópia)» in the same sector,
without machines.

### Plans (#61)

The Planos tab (TL-06, Figma `155:2007`) lists the model's active plans: an icon for how each
comes due (calendar by date, gauge by hours, clock for both), the interval and the «A vencer»
warning. The tab is in the URL (`?tab=plans`), so the header's primary action follows it
(«Adicionar plano»); `?plan=<id> | new` opens the editor.

- **Editor** (`model-panels.tsx` › `PlanPanel`): name; «Vence» by date, by operating hours, or
  both (whichever comes first); the intervals; the warnings, with a sentence that reads back
  what the técnico will get. The rules live in `plan-form.ts` (no Zod, so the client stays
  light) and the server action runs them again; the database repeats them as CHECKs.
- **What the database does:** a new plan opens a task on every active machine of the model; a
  changed interval or warning recomputes each open task from that machine's last maintenance;
  deactivating a plan cancels its open tasks (`plans_sync_tasks`, pgTAP in
  `120_scheduling.test.sql`). The toast says how many machines were touched.
- **Removing** (TL-12, `175:5067`) deactivates the plan instead of deleting it: tasks and logs
  keep pointing at it for history. The dialog gives the count of open tasks it cancels.
- **Guides:** the «Guias» count per plan and «Guias do plano» in the panel came with #63
  (see Guides below).

### Adding a machine (#62)

The Máquinas tab (`?tab=machines`) lists the model's machines across the floor with health,
«Próxima» and the hours left, using the same rows as an area list (`MachineList`); each row
opens the machine's panel on Setores. «Adicionar máquina» opens TL-07 (Figma `155:2785`,
`?edit=new-machine`). Setores links to the same panel from every sector and area (#78): the
header of a sector or area with machines, or the empty state of one without. The link carries
`&sector=<id>&area=<id>` so that sector and area start chosen, and `&from=sectors`, so saving
opens the new machine's panel in its area and Cancelar goes back to where the Team Lead was.

**Runtime flow:**

1. The panel (`add-machine-panel.tsx`, a client island) holds a draft: sector, area, name, model,
   the counter reading, and «Começar os planos hoje». Changing the sector resets the area and the
   model to that sector's first ones, because a machine may only use an area linked to its sector
   and a model from its sector.
2. As the Team Lead types, the name helper reads «Aparece como F2 · Cont9 em todo o InoTooL.» and
   «Planos que vão ser criados» shows each plan's first deadline. `firstDue` in `machine-form.ts`
   works it out with the domain's `cycleSchedule`, the same rule `schedule_task` uses in the
   database, so the preview matches what gets saved.
3. With the switch off, each plan asks for its last maintenance: a date for day-based plans, the
   counter for hour-based ones. A machine already on the floor at launch keeps its real deadlines
   instead of starting from today. Figma doesn't draw this state (TD-031).
4. «Adicionar máquina» runs `readMachineDraft` in the panel, so focus moves to the first field in
   error, then calls `createMachineAction` (`machine-actions.ts`). The action checks the role,
   parses the input with Zod, reads the model's active plans, runs `readMachineDraft` again and
   calls `create_machine`.
5. `public.create_machine` (migration `20261211100000_create_machine.sql`, security definer)
   does everything in one transaction. It checks the Team Lead and the rules, then inserts the
   machine; the `machines_sync_tasks` trigger opens one task per active plan. It moves each
   task's cycle start to the given last maintenance and inserts the first hours reading, which
   reschedules the open tasks, then schedules them once more. If anything fails, nothing is
   saved.
6. On success the panel closes onto the Máquinas tab, where the new row shows its health, and
   the toast says «F2 · Cont9 adicionada · 4 planos criados.»

**Errors:** a name already used in the area (`23505`) points at the name, «Já existe uma
máquina com este nome em Fiação 2.» The counter is required only when a plan runs on hours.
An area or model that left the sector meanwhile (`23503`) shows a banner and refreshes.

**Why a database function and not two inserts:** the machine, its reading and its tasks must
appear together. Two calls from the server could leave a machine with no reading, and so with no
hour-based deadline, if the second failed. One function also keeps the rule-bearing write in
the database (ADR-003).

**Extending:** a new rule on adding machines goes in `readMachineDraft` (shown in the panel) and
in `create_machine` (enforced), with a unit test and a pgTAP case. pgTAP:
`150_create_machine.test.sql`; unit: `machine-form.test.ts`; e2e: «a Team Lead adds a machine
and sees its tasks and health» in `e2e/models.spec.ts`.

### Who sees what

Everyone active can open the screen (read-only, with «Só o Team Lead altera as definições»).
Only the Team Lead sees the actions and the panels; a `?field=` link opened by anyone else shows
no panel, and the actions check the role again on the server.

### Preview without Supabase

`/dev/models` (dev builds only) renders the screen with the Figma example data: `?model=`,
`?field=`, `?edit=new-model`, `?tab=machines`, `?edit=new-machine`, and `?as=tecnico` for the
read-only view.

## The floor on real data (#64)

The sidebar tree, the top-bar switcher, the area list and the machine panel read the database.
A sector or area added on Setores shows everywhere on the next render: the panels call
`router.refresh()`, which re-renders the layouts as well as the page.

### Where each piece reads

| Piece                     | Read                                                          | Where                                                 |
| ------------------------- | ------------------------------------------------------------- | ----------------------------------------------------- |
| Sidebar tree, TL-08/TL-09 | `getFloor()`: sectors, links, areas, machines, models, health | sectors layout and page (one cached read per request) |
| Top-bar switcher          | `getFloorNav()`: sectors and their areas only                 | app layout, every page                                |
| Area list                 | `getAreaMachines(sector, area)`                               | sectors page, `?sector&area`                          |
| Machine panel             | `getMachineDetail(machine)`                                   | sectors page, `panel=machine`                         |

**URLs:** areas are shared between sectors (Fiação 2 is in Laminadores and in Contínuos), so an
area always comes with its sector: `?sector=<id>&area=<id>`. A link with only `?area=` falls back
to the first sector that has it. Ids are checked (`isUuid`) before any query; an unknown sector or
area is a 404.

### What each person sees (brief §3)

Everyone active reads machines, health, plans and hour readings. Tasks are readable only by the
Team Lead, Consulta, and a técnico for their own tasks and tasks in granted sectors, so:

- **Health and the next day-based deadline** come from `machine_health()` (security definer):
  everyone sees them, in the tree and the list.
- **Each plan's deadline and bar, the assignee and the last maintenance** come from the tasks the
  reader may see. A técnico outside the machine's sector sees the plans with their intervals and
  the note «Os prazos só aparecem a quem tem acesso a este setor.»
- **Names:** profiles are readable only by their owner and the Team Lead; a task assigned to
  someone else shows «Atribuída» to a técnico.

### Recording hours

«Registar horas» in the machine panel opens TC-12 (#93) as a step of the same panel
(`&step=hours`, cleared with the panel): a short intro, the counter with the previous reading, its
date and the difference as the técnico types, the machine's hour-based plans with the hours each
has left at the typed value, and «Guardar leitura» in the action bar (it submits the form through
the `form` attribute). Saved → a toast and back to the machine panel. Readings are not queued
offline: only logs are (ADR-008).

The form calls `recordHoursAction` (`features/floor/hours-actions.ts`), which
validates with Zod and calls `record_hours_reading`. The function checks the role (Team Lead;
técnico with sector access or an assigned open task), refuses a reading below the latest one
(`hours_below_previous`) and recomputes the hour-based deadlines. The form shows the panel only to
people who may record (`canRecordHours` mirrors the function), checks the number and the last
reading before sending, and moves focus back to the field on an error.

### Days and hours

`daysUntil(due, now)` (`@inotool/domain`) counts Lisbon calendar days, so a deadline at 06:00
tomorrow is «em 1 dia» at 23:00 today. `cycleProgress` gives the plan bar: the larger share of
the cycle's days or hours already used.

### Seed and preview

The development seed has six machines with fixed ids (Laminadores F1 Lam1–Lam3, F2 Lam1;
Contínuos F2 Cont3–Cont4), three plans, a model without plans (Lam3 shows «Sem plano») and an
hours reading on Cont4. `/dev/machines` previews the area list and the panel with the Figma
example data (`?panel=machine&machine=<id>`, `&as=tecnico`).

## Machines (#56)

- One row per physical machine: sector, working area, template, `is_active`, `position`.
- **Names repeat across areas** («Lam1» in F1 and in F2): `unique (working_area_id, name)`. Every
  list, email, push and PDF shows the area prefix, «F1 · Lam1». Never assume number sequences.
- **Template from the same sector:** `machine_templates` has `unique (id, sector_id)` and machines
  reference `(template_id, sector_id)`, so the database refuses a Contínuos template on a
  Laminadores machine.
- **`external_key`:** a stable, lowercase ID (generated as `m-` plus 12 hex characters when not
  given) for future MQTT topics (ADR-010). It doesn't change when a machine is renamed or moved.

## Archiving, restoring and deleting machines (#79)

Agreed with the lead on 15 Dec 2026. All three are `security definer` functions that check the
Team Lead (migration `20261215100000_machine_lifecycle.sql`); the screens come with #80.

| Function                 | What it does                                                                            | Refused when                                                   |
| ------------------------ | --------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `archive_machine(id)`    | `is_active = false`, `archived_at/by` set; `machines_sync_tasks` cancels its open tasks | not the Team Lead (42501); not on the floor (P0002)            |
| `restore_machine(id)`    | Back on the floor; each active plan opens a new cycle from today                        | name taken in the area meanwhile (23505); not archived (P0002) |
| `delete_machine(id)`     | Removes its tasks, readings and the machine in one transaction                          | any maintenance done on it (`machine_has_history`, 55000)      |
| `can_delete_machine(id)` | Whether to offer «Eliminar»: Team Lead and no history                                   | —                                                              |

- **Archive is the normal action.** The machine leaves every list, the tree and health (all
  queries read `is_active`), and its history stays: readings, closed and cancelled tasks, and
  the logs M4 adds.
- **History** is any task closed as done, the record of maintenance now and once logs exist.
  A machine with history can only be archived.
- **Names:** unique per area among machines on the floor only (`machines_area_name_active_key`,
  a partial unique index), so an archived «Cont9» frees the name.
- **Readings stay append-only.** `delete_machine` is the one exception: it sets a
  transaction-local setting that the append-only trigger accepts for that machine only;
  nobody holds a delete privilege on `hour_readings` anyway.
- A `before update` trigger keeps `archived_at/by` in step with `is_active` whatever path
  switches a machine off, and a CHECK keeps them consistent.
- Tests: `supabase/tests/database/170_machine_lifecycle.test.sql`.

**Screens (#80, not drawn in Figma: TD-033).** For the Team Lead the machine panel ends with
«Gerir máquina»:

- **Editar máquina** (`?edit=machine:<id>`) replaces the machine panel with a form: name, area
  within the machine's sector, model. It's a plain update under the Team Lead's write policy:
  the area must be linked to the sector (FK) and the name free among active machines in the
  area. A new model shows a note that the open tasks are replaced (`machines_sync_tasks`
  cancels them and opens the new model's plans from today). Saving returns to the machine's
  panel in its (possibly new) area.
- **Arquivar máquina** asks first, with the number of open tasks it cancels, then returns to
  the area without the machine.
- **Eliminar máquina** appears only when `can_delete_machine` says so, with an irreversible
  confirmation.
- **Máquinas arquivadas · N** on the sector page lists the sector's archived machines with
  when and by whom, and «Restaurar». If the name was reused meanwhile, restoring says so.

Actions: `features/floor/machine-actions.ts`; components: `features/floor/machine-manage.tsx`;
query: `getArchivedMachines` in `machine-queries.ts`; e2e: «a Team Lead edits, archives,
restores and deletes a machine» in `e2e/models.spec.ts`.

## Guides (#63)

Guias (TL-10, Figma `161:3246`) is the library of PDF manuals and company YouTube videos. A guide
belongs to a **machine model**, so it is available on every machine of that model («Fica
disponível nas 14 máquinas deste modelo»), and it is linked to the **plans** whose tasks show it
(«Ligar aos planos»). One guide may hold a PDF, a video, or both; the library shows one card for
each, and the counts follow the cards.

**Schema** (migration `20261211110000_guides_by_model.sql`, replacing #56's per-machine table,
which no screen had written yet):

- `guides`: `template_id`, `title`, `storage_path` with `file_name` and `file_size`, `youtube_url`.
  CHECKs: a PDF or a video; the PDF sits in its model's folder (`{template_id}/{uuid}.pdf`); the
  file name and size come with the path; at most 25 MB; only YouTube watch or youtu.be links.
- `guide_plans (guide_id, plan_id, template_id)`: both foreign keys include the model, so a link
  to another model's plan is refused (`plans` gained `unique (id, template_id)`).
- RLS: everyone active reads both; only the Team Lead writes. Storage: the `guides` bucket is
  private (PDF only, 25 MB); only the Team Lead uploads, and only into an existing model's folder.

**Runtime flow (adding a guide):**

1. The panel (`guide-panels.tsx` › `GuideEditor`) checks the chosen file on the device
   (`checkPdfFile`: PDF, not empty, at most 25 MB).
2. `prepareGuideUploadAction` checks the Team Lead and the file again and creates a one-time
   signed upload URL for `{template_id}/{uuid}.pdf`. A 25 MB file is far above a Server Action
   body, so the browser sends it straight to the private bucket with an XHR `PUT`, which reports
   progress for «A carregar · 62%».
3. «Guardar guia» calls `saveGuideAction`: same rules (`readGuideDraft`), then `verifyPdf` reads
   the object's size from Storage and its first bytes through a 60-second signed URL. If it
   doesn't start with `%PDF-`, the object is deleted and the panel says «Este ficheiro não é um
   PDF». Then it writes the guide and replaces its plan links. A PDF dropped before saving (× or
   Cancelar) is deleted with `discardUploadAction`; a replaced PDF is deleted after the save.
4. **Viewing:** a card opens the guide in the panel (`?guide=<id>`). The video shows a play button
   first and loads the `youtube-nocookie.com` player (the only frame host the CSP allows) only when
   pressed: nothing comes from YouTube until then. «Abrir PDF» goes to
   `/guides/<id>/pdf`, a route handler that reads the guide with the person's session and
   redirects (303, `no-store`) to a 5-minute signed URL, so the device's own viewer opens it. The
   file is never public. The in-app paged viewer of TC-04 needs pdf.js and is TD-032.

**Elsewhere:** the Planos tab shows a «Guias» count per plan and the plan panel lists «Guias do
plano» with the same cards. The machine panel's «Ver guia» opens Guias filtered to the machine's
model.

**Extending:** a guide rule goes in `guide-form.ts` (panel and action) and as a CHECK on
`guides`. Tests: `160_guides.test.sql` (pgTAP), `guide-form.test.ts` (unit), `e2e/guides.spec.ts`
(upload, a fake PDF refused, plan link, signed link, técnico read-only, removal). Preview without
Supabase: `/dev/guides` (`?guide=`, `?edit=new | <id>`, `?model=`, `?type=`, `?as=tecnico`).

## Assignment, task notes and machine notes (#111)

Migration `20261224100000_assignment_and_notes.sql`. Screens come in M5 (TL-02 #114, TL-04 #115).

**Assigning** goes through `assign_task(task, person, note?)` only (tasks have no write grants):

- Team Lead only (`42501` otherwise).
- The task must be open (`22023 task_closed`).
- The person must be an active técnico with access to the machine's sector
  (`22023 assignee_not_allowed`): the same people who could log it from «No meu setor».
- The note is trimmed, up to 500 characters (`22023 note_too_long`).
- Sets `assigned_to`, `assigned_by`, `assigned_at` and `assignment_note`. Unassigning (`null`)
  clears all four; a constraint keeps «by whom» and the note from outliving the assignee.

The #95 trigger then queues N-01 (and push, #96). `task_email_payload` now carries `note`, shown
as N-01's «Nota» row; push keeps N-03's text, which has no note. Reassigning to the same person
sends nothing; to someone new, N-01 goes to them only.

**Machine notes** (`machine_notes`): a note or a reminder (`remind_at`) on a machine, with its
author. Done or no longer relevant: `done_at`, kept out of the list but not deleted.

|       | Team Lead          | Técnico with the sector | Other técnico | Consulta |
| ----- | ------------------ | ----------------------- | ------------- | -------- |
| Read  | Yes                | Yes                     | No            | Yes      |
| Write | Yes, as themselves | No                      | No            | No       |

Who writes is brief §3's [A] assumption: Q3 is still open with INOVAFIL. If técnicos may add
notes, add an insert policy for them with the sector check. Reminders send nothing: brief §11
has no reminder event.

## Tests

- `supabase/tests/database/210_assignment_and_notes.test.sql`: who assigns and to whom, the
  note in N-01, unassigning, closed tasks, and notes read and written by role and sector.

- `supabase/tests/database/100_templates_and_plans.test.sql`: reads and writes per role, version
  numbering and immutability, plan interval rules.
- `supabase/tests/database/140_sector_areas.test.sql`: linking per role, machines only in linked
  areas, no unlinking an area with machines.
- `apps/web/features/floor/types.test.ts` and `apps/web/e2e/floor.spec.ts`: counts, the `edit`
  parameter, and a Team Lead adding, renaming and reordering a sector and its area.
- `supabase/tests/database/110_machines_and_guides.test.sql`: names per area, template sector
  rule, generated key, bucket settings.
- `supabase/tests/database/160_guides.test.sql`: guide content rules, plan links within the model,
  Storage policies per role.
- `packages/validation/src/template-fields.test.ts`: every field type and each rule above.
- `supabase/tests/database/150_create_machine.test.sql`: who may add, one transaction, duplicate
  names, areas and models outside the sector, the counter rule and last-maintenance starts.

## Extending

- A new field type: add it to `FIELD_TYPES` and the union, cover it in the test, then teach the
  editor preview and the log form to render it.
- Never edit a published version. Publish a new one.
