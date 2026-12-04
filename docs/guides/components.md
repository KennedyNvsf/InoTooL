# Components

The base components, built from Figma 02 — Components (`16:2`) on Radix primitives and the
design tokens (`docs/guides/design-tokens.md`). Ticket #5 covers actions, forms and status;
overlays, state patterns and the app shell come in later tickets.

Every component is in the dev-only gallery at **`/dev/components`** (`next dev`, or a build
with `E2E_MODE=1`). The e2e harness checks the gallery like any screen
(`docs/guides/testing.md`), so a component that breaks contrast, focus, reduced motion or
fit fails CI.

## What exists

| Component                                                | File                                 | Figma                                      | Client? |
| -------------------------------------------------------- | ------------------------------------ | ------------------------------------------ | ------- |
| `Button`, `IconButton`                                   | `components/ui/button.tsx`           | Actions `17:2`                             | yes     |
| `buttonVariants`, `iconButtonVariants`                   | `components/ui/button-variants.ts`   | Actions `17:2`                             | —       |
| `Spinner`                                                | `components/ui/spinner.tsx`          | Icon `loader-circle` (gap)                 | yes     |
| `Input`                                                  | `components/ui/input.tsx`            | Input `18:150`                             | no      |
| `Select`, `SelectItem`, `SelectGroup`, `SelectSeparator` | `components/ui/select.tsx`           | Select `69:1006`, Menu `69:1032`           | yes     |
| `Checkbox`                                               | `components/ui/checkbox.tsx`         | Checkbox `18:171`                          | yes     |
| `Switch`                                                 | `components/ui/switch.tsx`           | Switch `52:871`                            | yes     |
| `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent`         | `components/ui/tabs.tsx`             | Tab `19:107`                               | yes     |
| `Tooltip`, `TooltipProvider`                             | `components/ui/tooltip.tsx`          | not drawn (TD-013)                         | yes     |
| `StatusBadge`, `HealthMark`                              | `components/status/status-badge.tsx` | Status badge `18:184`, Health mark `19:35` | yes     |
| Tone mapping                                             | `components/status/tone.ts`          | —                                          | —       |

`field.tsx` holds what Input and Select share: the label/helper/error shell and the control
box classes.

**Icons** are `lucide-react`. All 49 icons in Figma's Icons section (`16:3`) are Lucide icons
under the same names (`bell` → `Bell`, `triangle-alert` → `TriangleAlert`), so there are no
custom SVG icon components. Components size the icons they contain (16 px on Medium, 20 px
on Large); pass the icon without a size.

## Using them

```tsx
import { Plus } from 'lucide-react'

import { StatusBadge } from '@/components/status/status-badge'
import { Button, IconButton } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectItem } from '@/components/ui/select'

<Button icon={<Plus />}>{t('add')}</Button>
<Button variant="secondary" onClick={close}>{t('cancel')}</Button>
<Button loading={pending}>{t('save')}</Button>
<IconButton label={t('notifications')} icon={<Bell />} />

<Input label={t('email')} helper={t('emailHelper')} error={errors.email} type="email" />
<Select label={t('technician')} value={id} onValueChange={setId}>
  <SelectItem value="jf">J. Ferreira</SelectItem>
</Select>

<StatusBadge health={machine.health} />            // Em dia · A vencer · Em atraso · Sem plano
<StatusBadge tone="ok" label={t('task.done')} />   // task states keep the meaning, change the word
```

Rules from the Figma descriptions:

- **One primary button** per view or panel. **Destructive** only for irreversible actions,
  usually inside a confirmation dialog.
- **`IconButton` always has a `label`** (its accessible name; the type requires it).
- **Health is colour + shape + word.** `HealthMark` alone (sidebar tree) carries the word as
  its accessible name; put it next to the machine name.
- Every label, helper and error is a translated string; no copy is built into components.

## Sizes: `auto` by default

Figma draws Medium (36 px, 14 px text) for desktop and Large (44 px, 16 px text) for touch.
The `size` prop on Button, IconButton, Input and Select defaults to **`auto`**: Large below
1280 px (phone and tablet are touch devices) and Medium from `desktop:` up. That gives 44 px
tap targets and 16 px inputs (no iOS zoom) without each screen choosing. Pass `md` or `lg`
only when a design fixes the size, e.g. a dense desktop table row. `IconButton size="sm"`
(32 px) is for dense desktop rows only.

Checkbox and Switch rows are at least 44 px tall below 1280 px; the whole row is the target
(the `<label>` wraps the control).

## States

| State    | How                                                                                                                                                                   |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hover    | Tailwind `hover:`, which only applies on devices that can hover. Colour only, 150 ms.                                                                                 |
| Pressed  | `active:scale-[0.97]` over the 120 ms `press` duration; no scale with reduced motion.                                                                                 |
| Focus    | The global 2 px `:focus-visible` ring (`globals.css`). Input and Select show a 2 px focus-ring border instead (1 px border + 1 px inset ring, so text doesn't shift). |
| Disabled | `disabled:` styles from `action/disabled`; helper text stays readable (TD-013).                                                                                       |
| Error    | `error` prop: `aria-invalid`, 2 px red border, triangle icon + message, `role="alert"` so it is announced.                                                            |
| Loading  | `Button loading`: `aria-busy`, clicks (and form submit) ignored, label kept so the width doesn't jump, spinner after 300 ms.                                          |

## Motion

Values come only from `lib/motion.ts` and the CSS duration/easing tokens.

| Component    | Motion                                                                 | Reduced motion           |
| ------------ | ---------------------------------------------------------------------- | ------------------------ |
| Button       | press scale 0.97 (120 ms, ease-out); colour 150 ms                     | colour only              |
| Switch       | knob on `spring.default` (interruptible); track colour 180 ms          | knob jumps, colour fades |
| Tabs         | underline slides between tabs (180 ms, ease-in-out); not on arrow keys | no slide                 |
| Select menu  | `animate-popover`: scale 0.96 → 1 + fade, 180 ms in / 120 ms out       | opacity, 150 ms          |
| Tooltip      | same keyframes at the 125 ms `tooltip` duration; 400 ms first delay    | opacity, 150 ms          |
| Checkbox     | box colour 180 ms; tick draws in (`animate-tick`)                      | tick fades in            |
| Status badge | tone change: colour and shape cross-fade with a 2 px blur, 300 ms      | opacity, 150 ms, no blur |
| Spinner      | turns (`animate-spin`)                                                 | doesn't turn             |

`animate-popover` and `animate-tick` are utilities in `globals.css`; they read Radix's
`data-state` so exit animations run before the element unmounts.

## Decisions and trade-offs

- **Radix via the `radix-ui` package**, written by hand with the Figma token names instead
  of generating shadcn files and rewriting them: same primitives (brief §20), less churn.
- **Composite form controls.** `Input` and `Select` take `label`, `helper` and `error` and
  render the whole field, like the Figma component. The shell wires `id`, `aria-describedby`
  and `aria-invalid`, so a form can't forget them.
- **Figma assets are used as files.** The health shapes are the SVGs exported from Figma
  (`components/status/marks/`, registered in `docs/guides/images.md`); the danger square is a
  token-coloured box, as drawn.
- **Most components are client components** because Radix and Motion need the browser.
  `Input` is not, so a server-rendered form can use it directly.
- **Gaps** (tooltip, spinner, plain select item, Button Small, disabled helper colour) are in
  TD-013, built from existing tokens until design draws them.

## Adding a component

1. Read its Figma set and description (02 — Components) and the Handoff page.
2. Build it in `components/ui/` (or a feature folder if only one feature uses it) with
   semantic tokens only; put variant logic in a `*-variants.ts` file with unit tests.
3. Add it to the gallery (`app/dev/components/`) in its states, with PT and EN strings in
   the `gallery` messages. The harness then checks it at every size and language.
4. Log any value missing from Figma in `docs/tech-debt.md` with its node.
5. Add it to the table above.
