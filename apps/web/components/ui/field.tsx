import { TriangleAlert } from 'lucide-react'
import { Label } from 'radix-ui'
import { useId, type ReactNode } from 'react'

import { cn } from '@/lib/utils'

/**
 * Size of a form control (Figma Input 18:150, Select 69:1006): Medium 36 px with 14 px text on
 * desktop; Large 44 px with 16 px text on tablet and phone, so iOS doesn't zoom. `auto` (the
 * default) is Large below 1280 px and Medium from there.
 */
export type FieldSize = 'md' | 'lg' | 'auto'

export type FieldProps = {
  label: string
  /** Hint under the control. Hidden while an error shows. */
  helper?: string
  /** Error message: 2 px red border, icon and text, never colour alone. Announced when set. */
  error?: string
  /**
   * Red border without a message of its own, when one message covers several fields (sign-in:
   * «Email ou nº de trabalhador incorretos» under the second field, both fields red).
   */
  invalid?: boolean
  size?: FieldSize
  className?: string
}

type FieldShellProps = FieldProps & {
  disabled?: boolean
  children: (control: {
    id: string
    'aria-describedby': string | undefined
    'aria-invalid': true | undefined
  }) => ReactNode
}

const labelSize: Record<FieldSize, string> = {
  md: 'type-label',
  lg: 'type-m-label',
  auto: 'type-m-label desktop:type-label',
}

/** Label, control and helper or error, with the ids that tie them together. */
export function FieldShell({
  label,
  helper,
  error,
  invalid = false,
  size = 'auto',
  disabled = false,
  className,
  children,
}: FieldShellProps) {
  const id = useId()
  const messageId = `${id}-message`
  const message = error ?? helper

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label.Root
        htmlFor={id}
        className={cn(
          labelSize[size],
          disabled ? 'text-action-disabled-text' : 'text-text-primary',
        )}
      >
        {label}
      </Label.Root>
      {children({
        id,
        'aria-describedby': message ? messageId : undefined,
        'aria-invalid': error || invalid ? true : undefined,
      })}
      {error ? (
        <p
          id={messageId}
          role="alert"
          className="flex items-center gap-1.5 type-body-sm text-status-danger-fg"
        >
          <TriangleAlert aria-hidden="true" className="size-3.5 shrink-0 text-status-danger-dot" />
          {error}
        </p>
      ) : helper ? (
        // The helper stays text/secondary when disabled, as on Figma's disabled Select (69:984):
        // Figma's disabled Input draws it in the disabled grey, which fails 4.5:1 (TD-013).
        <p id={messageId} className="type-body-sm text-text-secondary">
          {helper}
        </p>
      ) : null}
    </div>
  )
}

/**
 * Control box shared by Input and the Select trigger: 1 px strong border, hover border, and a
 * 2 px border on focus or error. The second pixel is an inset ring, so the text doesn't shift.
 */
export const controlBoxClasses = [
  'w-full rounded-sm border border-border-strong bg-bg-default text-text-primary',
  'transition-[border-color,box-shadow] duration-(--duration-hover) ease-standard',
  'hover:border-border-hover',
  'focus-visible:border-focus-ring focus-visible:shadow-[inset_0_0_0_1px_var(--color-focus-ring)] focus-visible:outline-none',
  'aria-invalid:border-status-danger-dot aria-invalid:shadow-[inset_0_0_0_1px_var(--color-status-danger-dot)]',
  'disabled:pointer-events-none disabled:border-border-default disabled:bg-action-disabled disabled:text-action-disabled-text',
].join(' ')

export const controlSize: Record<FieldSize, string> = {
  md: 'h-control-md type-body',
  lg: 'h-control-lg type-m-body',
  auto: 'h-control-lg type-m-body desktop:h-control-md desktop:type-body',
}

/** Icon size inside a control: 16 px on Medium, 20 px on Large. Applies to child SVGs. */
export const controlIconSize: Record<FieldSize, string> = {
  md: '[&_svg]:size-4',
  lg: '[&_svg]:size-5',
  auto: '[&_svg]:size-5 desktop:[&_svg]:size-4',
}
