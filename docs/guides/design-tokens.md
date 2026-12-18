# Design tokens

How Figma Foundations become CSS variables and Tailwind utilities. Source: Figma
`YU4eWtBYunGGq7Q7LrWKIK` › 01 — Foundations (Colour `12:2`, Typography `13:2`, Spacing and
shape `15:2`, Layout `15:103`, Motion `74:2`, Accessibility `15:187`).

## Where the tokens live

| File                          | Holds                                                                                                                             |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/app/globals.css`    | Every token: primitives, semantic colours, spacing, radius, shadows, breakpoints, fonts, easings, durations, `type-*` text styles |
| `apps/web/lib/motion.ts`      | The same motion values for `motion/react` (durations in ms, cubic-bezier arrays, springs)                                         |
| `apps/web/lib/motion.test.ts` | Fails if the CSS and TypeScript motion values drift apart                                                                         |
| `apps/web/lib/utils.ts`       | `cn()`: `clsx` plus a tailwind-merge that knows `type-*` styles conflict                                                          |

Tailwind 4 has no `tailwind.config`. The theme is the `@theme inline` block in `globals.css`.
It starts by clearing Tailwind's defaults (`--color-*: initial` and the same for radius, shadow,
text, font, breakpoint and ease), so only Figma values exist. `text-sm`, `rounded-xl`,
`bg-blue-500` and `shadow-lg` produce nothing.

## Naming: the Figma path is the class name

Figma's `bg/subtle` becomes the variable `--color-bg-subtle` and the utility `bg-bg-subtle`. The
doubled word is intentional: a class can be traced back to its Figma variable without a lookup
table.

| Figma                                            | Example utilities                                                          |
| ------------------------------------------------ | -------------------------------------------------------------------------- |
| `bg/*`                                           | `bg-bg-default`, `bg-bg-subtle`, `bg-bg-selected`, `bg-bg-inverse`         |
| `text/*`                                         | `text-text-primary`, `text-text-secondary`, `text-text-brand`              |
| `border/*`                                       | `border-border-default`, `border-border-strong`, `border-border-selected`  |
| `icon/*`                                         | `text-icon-default`, `text-icon-subtle`                                    |
| `action/*`                                       | `bg-action-primary hover:bg-action-primary-hover`, `bg-action-destructive` |
| `focus/ring`                                     | applied globally on `:focus-visible` (2 px outline, 2 px offset)           |
| `status/{ok,warning,danger,neutral}/{fg,bg,dot}` | `bg-status-warning-bg text-status-warning-fg`                              |

Primitives (`--petrol-700`, `--neutral-200`, …) are plain `:root` variables with no utilities,
just as Figma hides them from its pickers. Design with semantic tokens.

**Health is never colour alone.** Every state pairs colour, shape and word: Em dia ● green,
A vencer ▲ amber, Em atraso ■ red (red only for overdue), Sem plano ○ neutral.

### shadcn/ui compatibility

`components.json` points shadcn at `app/globals.css`. The shadcn variable names (`--primary`,
`--muted-foreground`, `--ring`, …) are defined as aliases of our tokens, so a component added
with `pnpm dlx shadcn add` renders in our palette. When a component is brought into the design
system, its classes are rewritten to the Figma names. App code never uses the aliases.

## Spacing, sizes, radius

- Spacing is a 4 px base (`--spacing: 0.25rem`), so a Tailwind step n is n × 4 px. The Figma scale
  2/4/6/8/12/16/20/24/32/40/48/64 maps to the steps 0.5/1/1.5/2/3/4/5/6/8/10/12/16. Use only
  those steps.
- Named sizes: `h-control-sm|md|lg` (32/36/44), `h-topbar` (48), `w-rail` (56), `w-sidebar`
  (240), `w-panel` (400), `max-w-content-max` (1120), `h-appbar` (56), `h-tabbar` (90),
  `h-actionbar` (110).
- Radius: `rounded-xs` 4 (checkbox, tags), `rounded-sm` 6 (buttons, inputs), `rounded-md` 8
  (cards, panels, rows), `rounded-lg` 12 (sign-in card, dialogs), `rounded-full` (badges,
  avatars, dots).
- Touch targets are 44 px (`h-control-lg`) on tablet and phone. 32 px controls only appear in
  dense desktop tables.

## Typography

Text styles are `type-*` utilities that set family, size, line height, tracking and weight
together. Never combine them with size utilities.

| Utility                                                            | Figma style                    | Use                                               |
| ------------------------------------------------------------------ | ------------------------------ | ------------------------------------------------- |
| `type-title-l` / `type-title-m`                                    | Desktop/Title L / M            | Page titles / panel and dialog titles             |
| `type-heading` / `type-subheading`                                 | Desktop/Heading / Subheading   | Section headings / table headers                  |
| `type-body` / `type-body-dense` / `type-body-sm`                   | Body/Default / Dense / Small   | Body, dense rows, captions                        |
| `type-label` / `type-label-sm` / `type-label-xs`                   | Label/Default / Small / XSmall | Buttons, tabs, badges                             |
| `type-mono` / `type-mono-strong` / `type-mono-sm`                  | Mono/Default / Strong / Small  | Hours, dates; machine IDs ("F1 · Lam3")           |
| `type-overline` / `type-numeral`                                   | Mono/Overline / Numeral        | Uppercase eyebrows / stat counts                  |
| `type-m-title` / `type-m-heading` / `type-m-body` / `type-m-label` | Mobile/*                       | Phone (below 1024). 16 px inputs prevent iOS zoom |

Inter and Geist Mono are loaded with `next/font/google`. The files are downloaded at build time
and served from our own origin. Mono styles use tabular figures.

## Breakpoints

| Prefix     | Min width | Layout (Figma)                                             |
| ---------- | --------- | ---------------------------------------------------------- |
| none       | 0         | Phone, designed at 390: bottom tab bar, full-screen detail |
| `tablet:`  | 1024      | Rail; the right panel is a sheet over a scrim              |
| `desktop:` | 1280      | Full shell; the right panel floats over content            |
| `wide:`    | 1440      | The right panel sits beside the content                    |

Write phone first, then override: `type-m-title tablet:type-title-l`.

## Icons

Lucide, under the Figma names. Figma draws every icon with a **1.67 px stroke at any size**
(14, 16, 20 px); Lucide would scale the stroke with the icon. `globals.css` sets
`svg.lucide { stroke-width: 1.67px }` with `vector-effect: non-scaling-stroke`, so every icon
matches without per-icon props. Don't pass `strokeWidth`.

## Motion

Use CSS for micro-interactions: `transition-colors duration-(--duration-hover) ease-standard`.
Use `motion/react` with `lib/motion.ts` for the panel, sheet and the "Guardar registo" sequence:

```tsx
import { duration, ease, seconds } from '@/lib/motion'

;<motion.aside
  initial={{ x: '100%' }}
  animate={{ x: 0, transition: { duration: seconds(duration.panel), ease: ease.drawer } }}
  exit={{ x: '100%', transition: { duration: seconds(duration.panelExit), ease: ease.drawer } }}
/>
```

Rules from Figma 74:2: actions done 100+ times a day never animate; exits run at about 75 % of
the entrance; only transform and opacity move. With `prefers-reduced-motion`, movement becomes
a 150 ms opacity fade (`reducedMotionTransition`), with no blur, scale, slide or stagger.

### Where motion is used (#81)

| What                      | How                                                                                                                                                                                                                                  |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Lists on first appearance | `animate-list-in` + `listItemStyle(index)`: fade up 4 px, 180 ms ease-out, 40 ms apart, capped at 12. Machine rows, sector cards, plan rows, guide cards. Rows added later enter the same way; existing rows don't replay on refresh |
| Tree fold                 | Motion height + opacity (180 ms in, 120 ms out); chevron rotates with a CSS transition; branches open on load don't animate                                                                                                          |
| Panel content             | Switching item cross-fades the body (keyed by title; 180 ms in, 120 ms out); the first open only slides                                                                                                                              |
| Press feedback            | Buttons scale to 0.97 (components); clickable rows and cards darken to `bg/pressed`                                                                                                                                                  |
| Reduced motion            | Every one of these becomes a 150 ms opacity fade: no movement, no stagger, no height                                                                                                                                                 |

Not animated, on purpose: rows leaving a list (lists are server-rendered; an exit animation would
need them on the client), keyboard navigation, typing. The e2e harness waits for finite
animations to finish before its checks (`settleAnimations`), so contrast is measured at full
opacity.

## Values that are not Figma variables

These are drawn in Figma without a variable or style. They are defined once in `globals.css`
with their node, and tracked as TD-009 in `docs/tech-debt.md` until design adds variables.

| Token                                          | Value                       | Figma node   |
| ---------------------------------------------- | --------------------------- | ------------ |
| `shadow-toast`                                 | 0 8 24 petrol-900 / 18 %    | 40:874       |
| `shadow-menu`                                  | 0 8 24 / 12 % + 0 1 3 / 6 % | 69:1032      |
| `shadow-drag`                                  | 0 8 20 / 14 %               | 87:1118      |
| `shadow-sheet`                                 | −8 0 32 / 16 %              | 62:231       |
| `shadow-knob`                                  | 0 1 2 / 20 %                | 52:868       |
| `color-inverse-control`                        | white / 24 %                | 40:878       |
| `content-max`, `appbar`, `tabbar`, `actionbar` | 1120, 56, 90, 110           | 15:103, 62:2 |
| `duration-reduced`                             | 150 ms                      | 74:2 (text)  |

Other drawn values without a variable, to be applied in their components with a note:

- 10 px gap between checkbox and label (18:151)
- 14 px gap in the phone checklist row (60:1045)
- 28 px content gap on TC-13 (176:1415)
- 3 px vertical badge padding (18:172)
- tree indents of 24 and 44 px (19:85)
- 36 px input text after a 16 px icon (12 + 16 + 8, Input 18:150)
- motion details: 400 ms plan bar, 400/600 ms sign-in, 60 ms delay before panel content,
  400 ms tooltip delay, 1.2 s skeleton pulse, 0.11 px/ms sheet-dismiss velocity, 2 px blur, 6 and 8 px rise, and
  scales of 0.97, 0.96 and 0.98

## Adding or changing a token

`pnpm check:release` fails on spacing steps off this scale unless the value is one of the
drawn exceptions above (`DRAWN_SPACING` in `scripts/release-guard/rules.ts`), and on the
removed Tailwind defaults (`text-sm`, `rounded-xl`, …).

1. Check that the value exists in Figma (a variable or a style). If it doesn't, log it in
   `docs/tech-debt.md` with its node and raise it with design.
2. Add it to `globals.css` under the matching group, using the Figma path as its name.
3. For motion tokens, update `lib/motion.ts` as well; the sync test will fail until both match.
