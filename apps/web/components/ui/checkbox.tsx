'use client'

import { Check } from 'lucide-react'
import { Checkbox as CheckboxPrimitive } from 'radix-ui'
import { useId, type ComponentProps } from 'react'

import { cn } from '@/lib/utils'

type CheckboxProps = Omit<ComponentProps<typeof CheckboxPrimitive.Root>, 'children'> & {
  label: string
}

/**
 * Checkbox row (Figma 18:171): checklist items in the log form and "Manter sessão iniciada".
 * The whole row is the target, at least 44 px tall below 1280 px (touch). The box fills and
 * the tick draws in over the 180 ms `micro` duration; with reduced motion the tick fades.
 *
 * Drawn values without a variable: 18 px box, 1.5 px border, 10 px gap to the label
 * (`docs/guides/design-tokens.md`).
 */
export function Checkbox({ label, className, disabled, id, ...props }: CheckboxProps) {
  const generatedId = useId()
  const checkboxId = id ?? generatedId

  return (
    <label
      htmlFor={checkboxId}
      className={cn(
        'flex min-h-control-lg cursor-pointer items-center gap-2.5 py-1 desktop:min-h-0',
        disabled && 'cursor-default',
        className,
      )}
    >
      <CheckboxPrimitive.Root
        id={checkboxId}
        disabled={disabled}
        className={cn(
          'flex size-[18px] shrink-0 items-center justify-center rounded-xs border-[1.5px] border-border-strong bg-bg-default',
          'transition-colors duration-(--duration-micro) ease-out',
          'data-[state=checked]:border-action-primary data-[state=checked]:bg-action-primary',
          'disabled:border-border-default disabled:data-[state=checked]:border-border-default disabled:data-[state=checked]:bg-action-disabled',
        )}
        {...props}
      >
        <CheckboxPrimitive.Indicator className="text-action-primary-text">
          <Check
            aria-hidden="true"
            // Figma's tick is a 1.67 px stroke at 14 px (18:163): 1.67 × 24 / 14 in the 24-unit viewBox.
            strokeWidth={2.86}
            className={cn('size-3.5 animate-tick', disabled && 'text-action-disabled-text')}
          />
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Root>
      <span
        className={cn('type-body', disabled ? 'text-action-disabled-text' : 'text-text-primary')}
      >
        {label}
      </span>
    </label>
  )
}
