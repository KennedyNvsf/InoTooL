# InoTooL — Design Direction Brief

> Copy of the living brief in Claude Docs (rev 33, 28 Nov 2026): https://claude.ai/artifact/JpLh25dShzW8MtKezJfrxR — the Claude Docs version is the source of truth. Figma: https://www.figma.com/design/YU4eWtBYunGGq7Q7LrWKIK/InoTooL (page 06 — Handoff has the screen index).

2026-10-19 · Kennedy

Version 1.4 · NortBrand. **Proposal accepted by INOVAFIL Engenharia (Nov 2026).** Developer handoff prepared in Figma.

Changelog: v1.4 — handoff prepared: delete confirmations, worker profile (language, notifications, sessions), log correction with a required reason, review of logs after "Não fui eu", Figma page 06 — Handoff; Portuguese and English; técnicos can add notes. v1.3 — states designed (empty, loading, error, offline, sign-in errors, first sign-in); Setores and Guias pages designed; machines and templates created in the app by the Team Lead; operating hours entered by hand in v1, machine readings over MQTT planned after launch (§17); sign-in is email + work ID only, with a new-device sign-in email. v1.2 — proposal accepted; machine templates completed (fields, plans by days/hours/both with their own "a vencer" warning, add machine); Consulta (Engenharia) role designed. v1.1 — maintenance counts as done when the técnico saves it (no sign-off); log editing and sector access defined (§3, §5); Figma pages reorganised to the NortBrand structure.

Figma: [InoTooL](https://www.figma.com/design/YU4eWtBYunGGq7Q7LrWKIK/InoTooL) (page Moodboard: sign-in reference, dashboard reference, primary colour, logo draft)

Legend: [C] confirmed · [A] assumed · [?] open

## 1. Project

| Item | Definition |
|---|---|
| Client | INOVAFIL, a Portuguese textile company [C] |
| Product | InoTooL, an internal web app for machine maintenance (working name from the logo draft) [C] |
| Users | The maintenance team: workers, Team Leads, and view-only roles such as the company engineer [C] |
| Platform | Responsive web. Designed desktop-first, then adapted to section tablets and phones [C] |
| Devices | Workers' phones at the machine · proposed tablets per section · a shared workshop laptop [C] |
| Stage | NortBrand proposal. Approved by the Team Lead and the company engineer [C] |
| Language | Portuguese [A] |

## 2. Business and problem

Maintenance on the spinning floor is logged on paper. That makes it hard to see which machine is due, who did what, and what a machine's history looks like. Nothing reminds anyone before a deadline passes. [C]

**Value proposition.** Every machine's schedule, health, guides and history in one place. The right worker is told before maintenance is due, and logging the work takes less effort than the paper form.

**What the proposal must prove.** The approvers are the Team Lead and the engineer. Within one demo, they should see three things:

- the state of the whole floor at a glance
- a task assigned and completed end to end
- a guide opened from a machine

The prototype is built around those three moments.

## 3. Users, roles and permissions

There are three roles. Everyone signs in with their email and work ID. [C]

| Capability | Worker | Worker with sector access | Team Lead (admin) | Viewer (engineer, others) |
|---|---|---|---|---|
| See machines, health, guides | Yes | Yes | Yes | Yes |
| See own tasks | Yes | Yes | Yes | — |
| Log maintenance | Tasks assigned to them | Any task on machines in their sector(s), assigned or not [C] | Any | No |
| Edit a saved log | Their own logs, within 24 h of saving [C] | Their own (24 h), plus any log in their sector(s) [C] | Any [C] | No |
| Add notes to a machine | [?] | [?] | Yes | No |
| Assign tasks, set reminders | No | No | Yes | No |
| Add workers, set roles, grant sector access (Team page) | No | No | Yes [C] | No |
| Manage sectors, machines, templates, guides | No | No | Yes | No |
| See all history | Own + machine | Own + their sector(s) | All | All (read-only) |

**Sector access** [C]. The Team Lead grants a worker general access to one or more sectors. For example, a worker on Continuos can log and edit any Continuos task, even one not assigned to them, but has no such access in Laminadores.

**Usage moments.** Workers use the app before and after an intervention, not during it. The one exception is consulting a guide mid-job. Floor lighting is good. [C]

**Design consequence.** Most screens can be information-rich. The guide viewer must still work on a phone held in one hand.

**Sign-in risk.** Email plus work ID is weak on its own, because both are often known to colleagues. Decided: email + work ID only, no password or code [C]. The design limits the risk: shared devices sign out after 15 minutes, 5 failed attempts pause sign-in for 5 minutes, errors never say which field is wrong, and the Team Lead can remove access at once. A new-device sign-in email lets workers report misuse with "Não fui eu" (§17).

## 4. Data model

The whole product hangs on one hierarchy. Sectors are customisable, and new ones can be added at any time. [C]

```
Sector              (Laminadores, Continuos, … customisable)
└─ Working area     (Fiação 1, Fiação 2)
   └─ Machine       (built from a template: sector + model)
      ├─ Maintenance plans   (due by time AND operating hours)
      │  └─ Tasks → Log entries   (fields from the template)
      ├─ Guides      (1 or more: PDF + optional YouTube video)
      ├─ Notes and reminders
      └─ Health state   (calculated from the schedule)
```

**Machine templates.** A template defines the log fields, plans and intervals for one sector and one model. Models differ within the same sector, so a Laminador template never applies to a Continuo, and two Laminador models may differ too. The paper-log structure for each template is still to be defined. [C]

**Starting inventory: 30 Rieter machines.** [C]

| Sector | Working area | Machines | Count |
|---|---|---|---|
| Laminadores (autolevelers) | Fiação 1 | Lam1–6, Lam8, Lam9, Lam10 | 9 |
| Laminadores (autolevelers) | Fiação 2 | Lam1–3, Lam5–8 | 7 |
| Continuos | Fiação 1 | Cont1–6 | 6 |
| Continuos | Fiação 2 | Cont1–8 | 8 |

**Two naming rules follow from this table:**

- Machine names repeat across areas (there is a Lam1 in both Fiação 1 and Fiação 2). Every list, notification and log must show the area, for example "F1 · Lam1".
- Numbers have gaps (no Lam7 in Fiação 1, no Lam4 in Fiação 2). The UI must never assume a sequence.

## 5. Goals and core journeys

**Primary goal.** No maintenance is missed, and logging one takes less effort than paper.

**Secondary goals.** A searchable history per machine. One trusted view of the floor for the Team Lead and the engineer.

**Worker journey (primary path)**

1. A notification arrives by email or WhatsApp. It names the machine ("F2 · Cont4"), the task and the due date.
2. The worker opens the task and reads the guide if needed: the PDF and the optional video.
3. The worker does the work, away from the screen.
4. The worker logs it, using the template fields and notes.
5. The machine's health updates.

**Team Lead journey**

1. The overview shows what is overdue, due soon, and recent activity, per sector.
2. The Team Lead assigns or reassigns tasks and adds reminders.
3. The Team Lead reviews logs and manages workers, machines and guides.

**Viewer journey.** The viewer checks health and history per sector or machine. Nothing in this view can be edited.

**Task lifecycle****:** Scheduled → Due soon → Due → Overdue → Done. A task counts as **Done as soon as the worker saves the log**, with no Team Lead sign-off [C]. Mistakes are fixed by editing the log: the Team Lead can always edit, and so can a worker with access to that sector [C].

## 6. Functional requirements

| Requirement | Who | Status |
|---|---|---|
| Sign in with email + work ID | All | [C] (strength [?]) |
| Add workers, set roles (Worker, Team Lead, Viewer) | Team Lead | [C] |
| Create and customise sectors and working areas | Team Lead | [C] |
| Add machines from a sector + model template | Team Lead | [C] |
| Maintenance plans due by calendar time and operating hours | System / Team Lead | [C] |
| Record operating hours per machine | ? | [?] how hours are read |
| Assign tasks, add notes and reminders | Team Lead | [C] |
| Notify by email and WhatsApp: assigned, due soon, overdue | System | [C] |
| Guides per machine: PDF, optional YouTube video, several per machine | Team Lead uploads · all read | [C] |
| Health state calculated from the schedule | System | [C] |
| Log maintenance with template-defined fields | Worker, Team Lead | [C] (fields TBD) |
| History per machine and per worker | All (by role) | [A] |
| Export history (PDF/CSV) for audits | Team Lead, Viewer | [?] |

## 7. Brand, personality and tone

**Logo draft** [C]. A Lucide "bolt" glyph (a hex nut) stroked in #1B3F48, beside the wordmark "InoTooL" in Lato Bold 16. The nut is apt for maintenance, but it is a stock icon. Before the final version, NortBrand should draw a custom mark on the same idea, so the logo can be owned. The mixed capitals "InoTooL" are distinctive; their intent needs confirming. [?] Lato stays inside the logo only.

**Personality:** clear, functional, precise, calm, trustworthy.

**Must not feel:** decorative, playful/consumer, cluttered, alarmist, like a generic admin template.

**Emotional direction.** In the first 5 seconds, the user should feel "I know what needs doing." After use: "That was faster than the paper."

**Voice.** Portuguese, short, verb-first labels: "Registar manutenção", "Atribuir tarefa". Machine-first naming ("F1 · Lam3"). Numbers and dates are always explicit ("em 3 dias · 120 h"), never vague.

Spectrum: Formal ──●──── Casual · Technical ──●───── Human · Minimal ─●────── Expressive

## 8. Visual direction

**Thesis: "The workshop's control panel."** The calm, bordered structure of a modern developer console, applied to machines instead of code. The product's colour comes from machine health, not decoration. [C: follow the references' look and feel]

| Reference | What we take | What we leave |
|---|---|---|
| Dashboard (developer-console app) | Icon rail + contextual sidebar + main area + right detail panel; top bar with context switcher and search; light neutral surfaces separated by 1px borders, no shadows; small radius; compact 13–14px type; one filled primary button per view; small pill badges for state; a mono label for technical headings; row lists with a chevron | The AI-assistant panel (that slot becomes the machine/task detail panel); the green primary (ours is petrol); code-template content |
| Sign-in (split card) | Form on the left with the logo top-left, welcome heading, labelled inputs, a full-width primary button and a quiet footer; a photo on the right with a short caption over it | Stock lifestyle photos, Google sign-in, "Create account" (workers are added by the Team Lead) |

**How the dashboard reference maps to InoTooL:**

- **Icon rail:** Overview · My tasks · Sectors · Tasks · Guides · Team · Settings
- **Sidebar:** Sector → working areas → machines, each with a health dot
- **Main area:** the machine or the list being worked on
- **Right panel:** task detail, log form or guide viewer, without leaving context
- **Top bar:** sector switcher, search (⌘K), notifications, user

**Sign-in photo.** Inovafil's own floor and Rieter machines, never stock imagery. Photos are needed. [?]

**Avoid:** decorative gradients, glassmorphism, filler charts, red used for anything but overdue, an icon on every row, dense colour.

## 9. Colour direction

One brand colour carries identity. A neutral system carries structure. A strict health palette carries meaning.

**Brand.** Petrol #1B3F48 [C], 11.4:1 on white. It is dark and industrial, but not black, so it reads as ink without the coldness of navy. It is used for the primary button, the active nav item, focus and the logo. Figma gets a full scale 50–900, with 50/100 for selected rows and subtle fills.

**Neutrals.** A cool grey tinted slightly toward petrol: page, surface, muted surface, border, text primary, secondary and tertiary. The structure comes from 1px borders, as in the reference.

**Health.** These are starting values, to be validated in Figma. Each one always pairs colour with an icon and a word, never colour alone.

| State | Meaning (from the schedule) | Starting colour | On white |
|---|---|---|---|
| Em dia (OK) | Next maintenance not yet near | Green #1F7A4D | 5.3:1 |
| A vencer (due soon) | Inside the warning window [?] | Amber #9A5B00 | 5.4:1 |
| Em atraso (overdue) | Past the due time or hours | Red #B42318 | 6.6:1 |
| Sem plano | No plan assigned yet | Neutral grey | — |

The green must read clearly apart from petrol. They differ in lightness and hue, and petrol never marks a state. Light mode only for now [A]. Dark mode is optional later if night shifts ask for it.

## 10. Typography direction

**Recommended: Inter for all UI, plus a mono for technical values.** Lato stays in the logo only.

| Role | Typeface | Desktop sizes |
|---|---|---|
| Page title | Inter Semi Bold | 24 / 20 |
| Section heading | Inter Semi Bold | 16 |
| Body | Inter Regular | 14 (13 in dense tables) |
| Label / button | Inter Medium | 13–14 |
| Caption | Inter Regular | 12 |
| Technical values: machine IDs, hours, dates, counters, mono headings | Geist Mono or JetBrains Mono [?] | 12–13 |

**Why.** The dashboard reference is a compact grotesque with a mono accent, and that is the look requested. Inter is the most legible choice at 13–14px. It has tabular numerals for hours and dates, which keeps columns aligned, and full Portuguese diacritics. The mono gives machine data its "spec plate" voice, like the reference's mono heading.

**Mobile.** Inputs at 16px, so phones don't zoom in. Body at 15–16px.

**Alternative.** For more industrial character, IBM Plex Sans + Plex Mono. It is still legible, but warmer and more engineered. NortBrand can show both side by side on the Foundations page.

## 11. Layout, density and responsive

**Density.** Information-rich for overviews and lists. Spacious and large-target for the few actions a worker takes: log, open guide, mark done.

**Desktop app shell (1440, also the shared laptop):**

- top bar, 48px
- icon rail, 56px
- contextual sidebar, 240px, collapsible
- fluid main area
- right detail panel, 400px, opens on selection

**Spacing and shape.** 4px base; spacing 4–64. Radius: 6 for inputs and buttons, 8 for cards and panels, 12 for the sign-in card. 1px borders. Shadows only on overlays: menus, dialogs, toasts.

| Breakpoint | Device | Behaviour |
|---|---|---|
| 1440 | Laptop / desktop | Full shell; right panel beside content |
| 1024 | Section tablet (landscape) | Sidebar collapses to the rail; right panel becomes an overlay sheet |
| 390 | Worker phone | Bottom tab bar (My tasks · Sectors · Guides · Profile); "My tasks" is home; detail and guides open full-screen; targets ≥ 44px |

**Shared laptop**** and section iPads.** The top bar shows a session countdown and a one-tap "Sair". The session signs out automatically after **15 minutes without use** and returns to sign-in [C].

## 12. Components and states

| Group | Components |
|---|---|
| Shell | Top bar, Icon rail item, Sidebar tree (sector → area → machine), Context switcher, Search (⌘K), Bottom tab bar (mobile) |
| Status | Health badge (dot + word), Status pill (task state), Due label ("em 3 dias · 120 h"), Role badge |
| Machines | Machine row (name, area, model, health, next due), Machine header, Machine card (tablet/mobile) |
| Tasks | Task row, Task detail panel, Assign dialog, Reminder and note item |
| Logging | Log form built from the template (text, number, hours, checklist, select, notes), Confirmation |
| Guides | Guide card (PDF / Video), PDF viewer, YouTube embed |
| Team | Worker row, Invite/add worker dialog |
| Base | Button (primary, secondary, ghost, destructive × sizes × states), Input, Select, Date and hours input, Checkbox, Tabs, Table, Dialog, Sheet, Toast, Avatar |
| Sign-in | Split card with photo panel |

Every list and panel needs **empty, loading and error states**. A failed notification also needs a visible state on the task, for example "WhatsApp not delivered".

## 13. Motion

**Tone: seamless and alive, never slow** [C]. Every touch gets an answer, every state change connects to the one before it, and nothing makes a técnico wait. The rules follow Emil Kowalski's *Animations on the Web*: how often something is seen decides whether it animates; ease-out answers the user (never ease-in); UI motion stays under 300 ms; exits are faster than entrances; only transform, opacity, clip-path and a light blur move; transitions and springs keep motion interruptible. Tokens live in the Figma **Motion** collection (durations and easings); the full spec is in Foundations › 06 Motion.

- **Micro:** buttons press to 0.97 (120 ms); checkbox ticks draw in; switches move on a spring; the tab underline slides; health badges morph colour and shape with a 2 px blur (300 ms) when a log changes them.
- **Macro:** the right panel slides from the right edge (260 ms in, 200 ms out, drawer curve); the tablet sheet slides over a scrim and can be dragged away; phone screens push in from the right with edge-swipe back; panel states cross-fade while the height grows; lists stagger 40 ms on first load only.
- **Pop-ups:** menus and selects scale 0.96 → 1 from their trigger (180 ms in, 120 ms out); dialogs scale from the centre; toasts rise from the bottom, stack, and pause on hover.
- **Choreography:** "Guardar registo" runs as one sequence: press → panel to Done → success check → health ▲ → ● on header, sidebar and map → plan bar resets → toast. All of it starts within 300 ms of the response and never blocks the next tap.
- **No animation:** keyboard shortcuts, ⌘K, typing, keyboard navigation in lists — things used 100+ times a day.
- **Reduced motion:** movement becomes a 150 ms fade; no blur, stagger or scale.

## 14. Information architecture

The home screen depends on the role: Team Lead and Viewer land on Overview, Worker lands on My tasks. [A]

```
Sign in
Overview          health by sector · overdue · due this week · recent logs
My tasks          assigned to me · due soon · done
Sectors
└─ Laminadores / Continuos / …
   └─ Fiação 1 / Fiação 2
      └─ Machine  [Overview · Plans · Guides · History · Notes]
Tasks             all tasks · assign · filter by sector, worker, state
Guides            library by sector and model
Team              workers · roles · add worker          (Team Lead)
Settings          sectors and areas · machine templates · notification rules  (Team Lead)
Profile           notification channels (email, WhatsApp) · sign out
```

## 15. Constraints and risks

| Area | Constraint or risk | Response |
|---|---|---|
| WhatsApp | The WhatsApp Business Platform needs Meta business verification, pre-approved message templates, worker opt-in, and is paid per message | Design the messages as templates now. Keep email as the guaranteed channel. Show delivery status on the task |
| Operating hours | Due-by-hours needs a reliable hour reading | Confirm the source: manual counter reading, by whom and how often. Design an "enter hours" step if it's manual |
| Templates | Log fields differ by sector and model and aren't defined yet | Build the log form from template fields, not fixed layouts |
| Naming | Same machine names in both areas | Always show the area prefix |
| Shared devices | Laptop and tablets are shared | Stronger sign-in, quick switch, auto sign-out |
| Privacy (GDPR) | Worker emails and phone numbers are personal data | Collect only what's needed. Workers choose their channels |
| Connectivity | Guides with YouTube video need internet on the floor | Confirm Wi-Fi coverage. PDFs should be cacheable |

## 16. Open questions and readiness

**Ready for Foundations: yes.** Brand colour, references, platform, roles and data model are known.

**Before key screens can be finalised:**

- [x] Approve this direction: references mapped as in §8, Inter + mono, petrol + health palette
- [x] Does "Done" need a Team Lead sign-off? No: done on save
- [x] Who can edit a log? Team Lead; workers with access to that sector; and every worker their own logs
- [x] Team page: the Team Lead grants sector access per worker
- [x] Time limit on correcting your own log: 24 h after saving
- [x] Shared devices sign out after 15 minutes without use
- [x] Template field changes apply to new logs only; saved logs keep their fields [C]
- [x] Changing a plan recalculates deadlines for every machine using that template, from each machine's last maintenance [C]
- [x] Each plan sets its own "a vencer" warning (e.g. 7 days or 150 h before) [C]
- [ ] Name and spelling: "InoTooL" as final?
- [x] Sign-in: email + work ID only, no password or one-time code [C]
- [x] Machine models: not needed up front. The Team Lead creates templates and adds machines in the app [C]
- [x] Operating hours: typed in by hand in v1, in each log and as a standalone reading. Machine readings over MQTT after launch, see §17 [C]
- [ ] Real intervals per plan and model
- [x] Notes: técnicos can add notes to their logs [C]
- [ ] Export for audits (PDF of a record, history per machine) — shown for Consulta, to confirm
- [ ] Photos of Inovafil's floor and machines (for sign-in and empty states), with permission
- [x] Languages: Portuguese and English, from day one [C]
- [ ] Does Inovafil's own brand need to appear (logo or colours)?
- [x] Notification sender (email address and WhatsApp Business account): the dev team decides [C]
- [ ] Removing a plan cancels its open tasks [A]
- [ ] Voiding a log returns the machine to its previous deadline and tells the worker [A]
- [ ] Every correction needs a reason [A]
- [ ] Team size: how many técnicos, Team Leads and Consulta users (dev team asks)
- [ ] Does the floor run 24/7 in shifts? (dev team asks)
- [ ] Phones: company or personal, iPhone or Android? Which tablets per section? (dev team asks)
- [ ] Wi-Fi coverage on the floor, per area (dev team asks)
- [ ] Past paper logs: import at launch or start fresh? (dev team asks)

**Next.** Once approved, NortBrand builds Foundations in the InoTooL Figma file: cover, colour variables with the health palette, type styles, spacing and radius. The two key screens follow: Sign-in and the Team Lead overview, built from components.

## 17. Notes for development

v1 counts operating hours by hand. Machine readings over MQTT may follow after launch, so the data model should leave room for them now.

- **Operating hours in v1.** A técnico types the counter reading, either in a maintenance log or as a standalone reading (TC-12 "Registar horas"). A reading lower than the previous one is rejected.
- **After launch: MQTT.** INOVAFIL may later publish hour counters from the machines as MQTT topics. Not in scope for v1, but build so it can be added without a rewrite:
    - Store hours as timestamped readings per machine, each with its source (manual or MQTT), not as one overwritten number.
    - Give every machine a stable identifier that can later be mapped to a topic.
    - Recalculate hour-based deadlines on any new reading, whatever its source.
    - Accept duplicate and out-of-order readings without breaking deadlines.
    - Keep manual entry as a fallback when a machine stops reporting.
- **Machines and templates** are created in the app by the Team Lead (TL-05 to TL-07). No machine list has to be imported before launch.
- **Offline logs.** A log saved without signal stays on the device, counts as done for the técnico, and is sent in order when the connection returns, keeping the time it was recorded.
- **New-device sign-in alert (N-04 to N-06).** The first time an account signs in on a device it hasn't used, the worker gets an email. "Não fui eu" ends every session of that account and emails the Team Lead the logs made on that device.
    - Recognise devices by an ID kept in the browser, separate from the session, so the 15-minute sign-out on shared devices doesn't make a known device look new.
    - Store with each session: browser, system, shared or personal, first seen.
    - Store with each log the session it was made in, so the Team Lead can list what to review.
    - No alert on a worker's very first sign-in. Always by email; it can't be turned off.
- **Languages.** Portuguese and English from day one: every screen, email and WhatsApp template in both. Each person picks a language in their profile; Portuguese is the default. Layouts must take longer or shorter text without cutting labels or buttons.
- **Notification sender.** The dev team decides the sending address and the WhatsApp Business account. The WhatsApp templates (N-03) need Meta's approval before launch.
- **Confirmations.** Removing a field or plan, deactivating access and voiding a log use the Dialog component. The title names the object, the message says what happens to saved data, and focus starts on Cancelar.
- **Corrections and voided logs.** A correction keeps the original in the history with author, time and a required reason. Técnicos correct their own logs within 24 h; the Team Lead any log. A voided log stays in the history, marked as voided, and the machine returns to its previous deadline.
- **Responsive.** Below 1440 px the right panel floats over the content instead of pushing it (checked at 1280 on the Handoff page).
- **States.** Rules are on the Figma page 03 — Patterns ("Estados"). Screens: TC-09 to TC-14, TL-08 to TL-16, AC-02 to AC-06. The full screen index and main flows are on the Figma page 06 — Handoff.