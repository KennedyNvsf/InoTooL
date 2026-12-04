import { cva, type VariantProps } from 'class-variance-authority'

/**
 * Button styles (Figma 02 — Components › Actions: Primary 17:53, Secondary 17:104, Ghost 17:155,
 * Destructive 17:206, Icon button 17:239). Kept apart from the component so the variant logic
 * is unit-tested without rendering.
 *
 * - Hover changes colour only on fine pointers (Tailwind's `hover:` is `@media (hover: hover)`),
 *   over 150 ms.
 * - Pressed scales to 0.97 over the 120 ms `press` duration. With reduced motion there is no
 *   scale, only the colour change.
 * - Focus is the global 2 px `:focus-visible` ring (Foundations › Accessibility).
 */
export const buttonVariants = cva(
  [
    'relative inline-flex shrink-0 items-center justify-center gap-2 rounded-sm whitespace-nowrap select-none',
    'transition-[background-color,border-color,color,scale] duration-(--duration-hover) ease-standard',
    'active:scale-[0.97] active:duration-(--duration-press) active:ease-out',
    'motion-reduce:transition-colors motion-reduce:active:scale-100',
    'disabled:pointer-events-none aria-busy:pointer-events-none',
    '[&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        primary:
          'bg-action-primary text-action-primary-text hover:bg-action-primary-hover active:bg-action-primary-pressed disabled:bg-action-disabled disabled:text-action-disabled-text',
        secondary:
          'border border-border-strong bg-action-secondary text-text-primary hover:bg-action-secondary-hover active:bg-bg-muted disabled:border-border-default disabled:bg-action-disabled disabled:text-action-disabled-text [&_svg]:text-icon-default disabled:[&_svg]:text-action-disabled-text',
        ghost:
          'text-text-primary hover:bg-bg-muted active:bg-bg-pressed disabled:text-action-disabled-text [&_svg]:text-icon-default disabled:[&_svg]:text-action-disabled-text',
        destructive:
          'bg-action-destructive text-action-primary-text hover:bg-action-destructive-hover active:bg-action-destructive-pressed disabled:bg-action-disabled disabled:text-action-disabled-text',
      },
      size: {
        /** Medium 36 px: desktop. */
        md: 'h-control-md px-4 type-label [&_svg]:size-4',
        /** Large 44 px: touch. */
        lg: 'h-control-lg px-5 type-m-label [&_svg]:size-5',
        /** Large below 1280 px (phone and tablet are touch), Medium on desktop. The default. */
        auto: 'h-control-lg px-5 type-m-label desktop:h-control-md desktop:px-4 desktop:type-label [&_svg]:size-5 desktop:[&_svg]:size-4',
      },
    },
    defaultVariants: { variant: 'primary', size: 'auto' },
  },
)

export type ButtonVariantProps = VariantProps<typeof buttonVariants>

/**
 * Icon-only ghost button (17:239). Small 32 px is for dense desktop rows only; touch targets
 * stay 44 px, so `auto` is Large below 1280 px.
 */
export const iconButtonVariants = cva(
  [
    'relative inline-flex shrink-0 items-center justify-center rounded-sm text-icon-default select-none',
    'transition-[background-color,color,scale] duration-(--duration-hover) ease-standard',
    'hover:bg-bg-muted active:scale-[0.97] active:bg-bg-pressed active:duration-(--duration-press) active:ease-out',
    'motion-reduce:transition-colors motion-reduce:active:scale-100',
    'disabled:pointer-events-none disabled:text-action-disabled-text',
    '[&_svg]:shrink-0',
  ],
  {
    variants: {
      size: {
        sm: 'size-control-sm [&_svg]:size-4',
        md: 'size-control-md [&_svg]:size-5',
        auto: 'size-control-lg desktop:size-control-md [&_svg]:size-5',
      },
    },
    defaultVariants: { size: 'auto' },
  },
)

export type IconButtonVariantProps = VariantProps<typeof iconButtonVariants>
