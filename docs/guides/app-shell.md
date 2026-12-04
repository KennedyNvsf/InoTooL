# App shell

The frame every signed-in screen sits in, built from Figma 04 — Templates (T-01 desktop
`62:4`, T-02 tablet `62:143`, T-03/T-04 phone `62:235`, `62:328`) and Foundations › Layout
(`15:103`). Ticket #7. It uses static demo data (`features/shell/demo-data.ts`) until the
floor model arrives in M3, and sits behind sign-in from M2.

## Layout by screen size

| Width     | Top            | Left                        | Content            | Right panel                            | Bottom                     |
| --------- | -------------- | --------------------------- | ------------------ | -------------------------------------- | -------------------------- |
| < 1024    | App bar, 56 px | —                           | Scrolls, 16 px pad | Full-screen detail (back + action bar) | Tab bar, 56 px + safe area |
| 1024–1279 | Top bar, 48 px | Rail, 56 px                 | Scrolls, 24 px pad | Sheet over the 32 % scrim              | —                          |
| 1280–1439 | Top bar        | Rail + sidebar tree, 240 px | Scrolls, 32 px pad | Floats over the content                | —                          |
| ≥ 1440    | Top bar        | Rail + sidebar tree         | Scrolls            | Beside the content, 400 px             | —                          |

The page fills the viewport (`h-dvh`) and **only the main area scrolls**. The bars are placed
by the layout, not with `position: fixed`, so content never passes under them and keyboard
focus can't be hidden behind them (WCAG 2.4.11). The phone bars add the device's safe-area
insets (`env(safe-area-inset-*)`; the viewport uses `viewport-fit=cover`).

## Files

```
app/(app)/layout.tsx              the shell: skip link, top bar, app bar, rail, content, panel, tab bar
app/(app)/(pages)/…               sections without a sector context (overview, my tasks, tasks, guides, team, profile)
app/(app)/sectors/layout.tsx      sector pages: sidebar tree + content
app/(app)/sectors/page.tsx        T-01 demo: an area's page header and machine list
app/(app)/*/template.tsx          150 ms cross-fade when moving between sections
features/shell/
  top-bar.tsx                     logo · sector/area switcher · search trigger · notifications · user menu
  rail.tsx, phone-bars.tsx        rail (tablet+), phone app bar and tab bar
  navigation.ts                   rail and tab items, current-item and sector-context rules
  machine-tree.tsx                sector → area → machine tree (desktop)
  machine-list.tsx                Machine rows (Figma 20:118), columns by container width
  page-header.tsx                 overline · H1 · summary · actions (Figma 23:134)
  shell-main.tsx, skip-link.tsx   the scrolling <main> and the skip link
  right-panel.tsx                 the URL-driven panel in its three forms
  machine-panel.tsx               demo panel content (Detail rows 35:651)
  panel-url.ts                    read and write ?panel=…
  placeholder-page.tsx            sections that arrive in a later milestone
```

## The right panel and the URL

The open panel is part of the URL: `/sectors?area=lam-f1&panel=machine&machine=lam-f1-lam3`.
A reload, a shared link, an email or a push notification opens the same view.

1. A row or tree link is a normal `<Link>` to the same page with the panel parameters added
   (`withPanel`), with `scroll={false}`. It carries `data-panel-trigger="machine:<id>"`.
2. `RightPanel` (client) reads the parameters (`readPanel`). The screen size decides the form:
   docked `<aside>` from 1280 px, otherwise a modal `Sheet`. The server can't know the screen,
   so the panel renders after hydration (`useMediaQuery` returns `null` until then).
3. Closing (Esc, ✕, the scrim, swipe, the phone's back button) replaces the URL without the
   panel parameters (`withoutPanel`) and focuses the element with the matching
   `data-panel-trigger`.

- **Docked** (desktop): non-modal. Focus moves to the panel title when it opens; Esc closes
  it unless a menu, popover or dialog is open above it.
- **Sheet** (tablet, phone): modal, focus trapped (Radix Dialog). On phones the sheet header
  becomes the App bar · Detail (back button, mobile heading) and the footer the Action bar
  (Large buttons, bottom safe area), so the panel is the T-04 detail screen.
- Motion: slides on `ease/drawer`, 260 ms in, 200 ms out; reduced motion fades (150 ms).

To add a panel: add a kind to `PanelKind` and its parameter in `panel-url.ts`, its content
component next to `machine-panel.tsx`, and a branch in `RightPanel`.

## Navigation

- **Rail** (tablet+): Visão geral, As minhas tarefas, Setores, Tarefas, Guias, Equipa. Each is
  a link with its name as `aria-label` and as a tooltip on hover and focus;
  `aria-current="page"` marks the current section. No animation on change; the content
  cross-fades.
- **Tab bar** (phone): As minhas tarefas («Tarefas») · Setores · Guias · Perfil.
- Which items a person sees will follow their role once sign-in exists (M2).
- **Sector switcher** in the top bar shows only on sector pages (`hasSectorContext`).
- **Search** (⌘K) and **notifications** are triggers only; their popovers say when the
  feature arrives (M3, M2). The user menu has Perfil and a disabled Sair until sign-in.

## Accessibility

- Skip link «Saltar para o conteúdo» is the first Tab stop and focuses `<main id="main">`.
- Landmarks: `header` (top bar or app bar), `nav` «Principal» (rail or tab bar), `nav`
  «Máquinas» (tree), `main`, `aside` (docked panel). One H1 per page, in the page header.
- Tree branches are disclosure buttons (`aria-expanded`); machines are links with
  `aria-current` when selected. It is a nested list, not an ARIA tree widget: Tab moves
  through it, with no extra keys to learn.
- Every shell screen, with and without the panel, is in the e2e harness; `e2e/shell.spec.ts`
  checks the URL state, Esc and focus return, the skip link and the landmarks.

## Decisions and trade-offs

- **Machine list columns follow the list's width** (container queries, `@container`), not
  the viewport, because the docked panel narrows the content at 1440 px.
- **Dates are always day first** (`lib/format.ts`): EN uses `en-GB`, as people on a
  Portuguese floor read dates.
- **Placeholder sections** say which milestone brings them instead of showing invented data.
- **Phone action bar** lives in the detail (panel) screen, as in T-04. List pages keep their
  actions in the page header.
- **Rail items stay 40 px** as drawn (8 px apart, which meets WCAG 2.5.8), although touch
  targets are otherwise 44 px; raised with design in TD-014.
- **Logo** is Figma's draft: Lucide `bolt` and a Lato Bold wordmark, loaded with `next/font`
  for the logo only (TD-014).
