import type { ComponentProps } from 'react'

import { cn } from '@/lib/utils'

import { controlBoxClasses, FieldShell, type FieldProps } from './field'

type TextareaProps = Omit<ComponentProps<'textarea'>, 'size'> & Omit<FieldProps, 'size'>

/**
 * Multi-line text with label and helper (Figma Textarea, «Notas» on TC-05 64:709). Same box as
 * Input; grows by rows, never shrinks below three lines.
 */
export function Textarea({
  label,
  helper,
  error,
  invalid,
  className,
  disabled,
  rows = 4,
  ...props
}: TextareaProps) {
  return (
    <FieldShell
      label={label}
      helper={helper}
      error={error}
      invalid={invalid}
      disabled={disabled}
      className={className}
    >
      {(control) => (
        <textarea
          {...control}
          rows={rows}
          disabled={disabled}
          className={cn(
            controlBoxClasses,
            'min-h-24 resize-y px-3 py-2 type-m-body placeholder:text-text-tertiary desktop:type-body',
          )}
          {...props}
        />
      )}
    </FieldShell>
  )
}
