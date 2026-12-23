# Testing

Three layers, each run by CI (`docs/guides/ci.md`):

| Layer      | Tool             | Where                           | Command         |
| ---------- | ---------------- | ------------------------------- | --------------- |
| Unit       | Vitest           | `**/*.test.ts` next to the code | `pnpm test`     |
| Database   | pgTAP            | `supabase/tests/`               | `pnpm db:test`  |
| End-to-end | Playwright + axe | `apps/web/e2e/`                 | `pnpm test:e2e` |

This guide covers the end-to-end **screen harness** (ticket #4): one set of checks that every
screen passes, so the definition of done is tested, not remembered.

## The screen harness

```
e2e/
  screens.ts                  the registry: every screen the app ships
  harness.spec.ts             runs every check on every screen, locale and viewport
  harness-self-test.spec.ts   proves each check catches a deliberate violation
  harness/checks.ts           the checks, each returning a list of problems
  harness/locales.ts          PT, EN and the pseudo-locale
```

### What runs

For every screen in `screens.ts`:

| Check                | PT  | EN  | Pseudo | What fails it                                                      |
| -------------------- | --- | --- | ------ | ------------------------------------------------------------------ |
| HTTP status          | ✓   | ✓   | ✓      | Status differs from the registry (200 unless stated)               |
| `lang` attribute     | ✓   | ✓   | ✓      | Not `pt-PT` / `en`                                                 |
| One H1               | ✓   | ✓   | ✓      | Zero or more than one `<h1>`                                       |
| Horizontal overflow  | ✓   | ✓   | ✓      | The page scrolls sideways; names the innermost too-wide elements   |
| Cut text             | ✓   | ✓   | ✓      | Text hidden by `overflow: hidden`, an ellipsis or a line clamp     |
| axe, WCAG 2.2 AA     | ✓   | ✓   |        | Any violation; rule, elements and help link in the message         |
| Pseudo-locale active |     |     | ✓      | The pseudo text didn't render (server flag missing)                |
| Keyboard focus       |     | ✓   |        | A focused element has no 2 px ring, is off screen or under a layer |
| Reduced motion       |     | ✓   |        | With `reduce`, an animation or transition moves transform/scale    |

Each row runs in every Playwright project, one per Figma breakpoint:

| Project            | Viewport   | Where                      |
| ------------------ | ---------- | -------------------------- |
| `desktop-chromium` | 1440 × 900 | CI and local               |
| `tablet-chromium`  | 1024 × 768 | CI and local               |
| `phone-chromium`   | 390 × 844  | CI and local               |
| `phone-webkit`     | 390 × 844  | Local only (CLAUDE.md, CI) |

Focus and motion don't depend on the language, so they run once, in EN. axe is skipped in
the pseudo-locale because it would only repeat the EN result.

The layout checks use **soft assertions**: one failing run lists every broken check for that
screen, not only the first. A failure reads like this:

```
Error: one H1: 1 problem(s)
  - Expected exactly one <h1>, found 2: "InoTooL", "Deliberate second H1".
Error: horizontal overflow: 1 problem(s)
  - The page scrolls sideways by 526 px at 390 px wide. Wider than the viewport: div "Deliberately wide".
```

### The pseudo-locale

English with accented letters and about 30 % more text (Figma Accessibility `15:187`), e.g.
"Page not found" → "Págé ñót fóúñd ~~~~". It shows labels that a longer translation would cut
before the translation exists.

- `i18n/pseudo.ts` does the transform. ICU arguments, plural syntax, `#` and rich-text tags
  are kept, so messages with variables still render. The padding is short words, so it wraps
  like real text.
- It is **off unless the server has `E2E_MODE=1`**, which only `playwright.config.ts`
  sets. The same flag turns on dev-only routes such as the component gallery
  (`/dev/components`, `docs/guides/components.md`), which the harness checks like a screen. With the flag on, the cookie `inotool-pseudo=1` switches it on for that browser.
  Production never has the flag, so the cookie does nothing there.
- The "pseudo-locale active" check fails the run if the flag goes missing, so the run can't
  pass quietly in plain English.

### Focus

The check presses Tab through the page (Alt+Tab in WebKit, which skips links on plain Tab
like Safari) and checks every element that receives focus:

1. it shows the focus ring: a 2 px outline or a ring shadow (`:focus-visible` in
   `globals.css`);
2. its centre is on screen and not covered by another element, such as a fixed tab bar
   (WCAG 2.4.11). When the app shell adds fixed layers (#7), this is what catches focus
   hidden under them; the usual fix is `scroll-padding` on the scroll container.

## Signed-in screens

The app is behind sign-in (#23), so e2e needs a real database:

- **CI** starts local Supabase in the e2e jobs, which also loads `supabase/seed.sql`.
  `scripts/supabase-local-env.mjs` passes its URL and keys to the app and sets `E2E_SUPABASE=1`.
- **`e2e/auth.setup.ts`** (the Playwright `setup` project, a dependency of every other project)
  signs in through the real form as Team Lead, técnico and Consulta, and saves each session to
  `e2e/.auth/<role>.json` (gitignored).
- **A screen with `role`** in `screens.ts` reuses that session; specs do the same with
  `test.use({ storageState: storageStateFor('team_lead') })`.
- **Without local Supabase** (no Docker), signed-in tests skip with a clear message. Run
  `pnpm db:start`, export the values `node scripts/supabase-local-env.mjs` prints, then
  `pnpm test:e2e`.
- **Client IP:** the sign-in rate limit counts per IP, and every request comes from 127.0.0.1,
  so each sign-in test sends a unique `x-forwarded-for` (`uniqueClientIp`). It's unique per
  test, project, retry and run, because desktop and phone run in parallel and a lockout lasts
  5 minutes.

## Adding a screen

Add one line to `screens.ts` in the PR that builds the screen:

```ts
{ name: 'tl-01 machines', path: '/maquinas' },
{ name: 'tl-02 machine panel', path: '/maquinas?maquina=f1-lam1&painel=detalhe' },
{ name: 'not found', path: '/harness-missing-page', status: 404 },
```

- One entry per **state** worth checking: panel open, filter applied, empty list. The state
  comes from the URL (CLAUDE.md, Rendering), so a path is enough.
- `role` (`tecnico`, `team_lead`, `consulta`) marks a signed-in screen. Until sign-in exists
  (M2) those entries are skipped with a note; the sign-in ticket adds the sign-in step to the
  harness.

Nothing else changes: the new screen runs every check, in every locale, at every viewport.

## Adding a check

1. Write it in `harness/checks.ts` as `(page) => Promise<string[]>`, one plain-language
   problem per string, naming the element (`describeElement`).
2. Add a deliberate violation to `harness-self-test.spec.ts` and assert the exact message.
3. Call it from `harness.spec.ts`.

The self-test runs once (desktop Chromium) on fixture pages built with `setContent`. If a
check stops catching its violation, the self-test fails before the harness can pass a broken
screen.

## The M4 worker flow (#98)

`e2e/m4-worker-flow.spec.ts` is M4's exit criterion (brief §26), on the 390 Chromium project
only (it writes to the database):

1. **Assignment.** The open «Limpeza e afinação» task on F1 · Lam2 is assigned to João with the
   secret key, as TL-04 will do in M5. The database trigger queues N-01 (#95); the test renders
   it from that payload and checks the subject and the «Abrir tarefa» link.
2. **Online.** João opens the task from the email's link, ticks «Cilindros limpos», saves, and
   sees «Manutenção registada»; the log is in the database.
3. **Offline.** Same on F2 · Lam1 with the connection off: «Guardado neste dispositivo», «1
   registo por enviar», nothing on the server. Back online, the sync engine sends it and the
   counter goes.

Each run closes the two tasks, and the next cycle opens new ones, so it can run again on the same
database.

**By hand on staging (needs Resend):** the email reaching the test inbox. Assign a task to a
técnico on staging (until TL-04, in the Supabase table editor), wait for the 5-minute backstop
or call the dispatcher, and check the NortBrand test inbox for «Nova tarefa · …». Record the
result in the milestone's PR.

## Running

```bash
pnpm build && pnpm test:e2e                                    # everything, as CI does (plus WebKit)
pnpm --filter @inotool/web exec playwright test --project=phone-chromium
pnpm --filter @inotool/web exec playwright test -g "not found"
pnpm --filter @inotool/web exec playwright show-trace <trace.zip>   # after a failure
```

The harness runs against `next start` on port 3100, so build first. Playwright fills
missing environment variables with obviously fake values (no real services are needed yet).
In CI the e2e job runs on PRs labelled `e2e` and before each milestone closes; locally it
takes about 4 minutes with WebKit.
