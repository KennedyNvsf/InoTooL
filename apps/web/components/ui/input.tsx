import type { ComponentProps, ReactNode } from 'react'

import { cn } from '@/lib/utils'

import {
  controlBoxClasses,
  controlIconSize,
  controlSize,
  FieldShell,
  type FieldProps,
  type FieldSize,
} from './field'

type InputProps = Omit<ComponentProps<'input'>, 'size'> &
  FieldProps & {
    /** Leading icon, e.g. `<Mail />`. 16 px on Medium, 20 px on Large. */
    icon?: ReactNode
  }

/** With an icon the text starts after 12 px padding + the icon + an 8 px gap (Figma 18:150). */
const paddingWithIcon: Record<FieldSize, string> = {
  md: 'pl-9',
  lg: 'pl-10',
  auto: 'pl-10 desktop:pl-9',
}

/** Text field with label and helper (Figma 18:150). Placeholder uses text/tertiary. */
export function Input({
  label,
  helper,
  error,
  invalid,
  size = 'auto',
  icon,
  className,
  disabled,
  ...props
}: InputProps) {
  return (
    <FieldShell
      label={label}
      helper={helper}
      error={error}
      invalid={invalid}
      size={size}
      disabled={disabled}
      className={className}
    >
      {(control) => (
        <div className="relative">
          {icon ? (
            <span
              aria-hidden="true"
              className={cn(
                'pointer-events-none absolute inset-y-0 left-3 flex items-center text-icon-default [&_svg]:shrink-0',
                disabled && 'text-action-disabled-text',
                controlIconSize[size],
              )}
            >
              {icon}
            </span>
          ) : null}
          <input
            {...control}
            disabled={disabled}
            className={cn(
              controlBoxClasses,
              controlSize[size],
              'px-3 placeholder:text-text-tertiary',
              icon ? paddingWithIcon[size] : null,
            )}
            {...props}
          />
        </div>
      )}
    </FieldShell>
  )
}
