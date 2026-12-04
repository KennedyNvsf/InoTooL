'use client'

import { Check, ChevronDown } from 'lucide-react'
import { Select as SelectPrimitive } from 'radix-ui'
import type { ComponentProps, ReactNode } from 'react'

import { cn } from '@/lib/utils'

import {
  controlBoxClasses,
  controlIconSize,
  controlSize,
  FieldShell,
  type FieldProps,
} from './field'

type SelectProps = Omit<ComponentProps<typeof SelectPrimitive.Root>, 'dir'> &
  FieldProps & {
    placeholder?: string
    children: ReactNode
  }

/**
 * Single choice from a list (Figma Select 69:1006). Same sizes and rules as Input. Open = 2 px
 * focus border and the chevron flipped; the menu opens below (Menu 69:1032). Arrow keys move
 * the highlight, Enter selects, Esc closes (Radix Select).
 */
export function Select({
  label,
  helper,
  error,
  size = 'auto',
  placeholder,
  className,
  disabled,
  children,
  ...props
}: SelectProps) {
  return (
    <FieldShell
      label={label}
      helper={helper}
      error={error}
      size={size}
      disabled={disabled}
      className={className}
    >
      {(control) => (
        <SelectPrimitive.Root disabled={disabled} {...props}>
          <SelectPrimitive.Trigger
            {...control}
            className={cn(
              controlBoxClasses,
              controlSize[size],
              controlIconSize[size],
              'group flex items-center gap-2 pr-2 pl-3 text-left',
              'data-[state=open]:border-focus-ring data-[state=open]:shadow-[inset_0_0_0_1px_var(--color-focus-ring)]',
              'data-placeholder:text-text-tertiary',
            )}
          >
            <span className="min-w-0 flex-1 truncate">
              <SelectPrimitive.Value placeholder={placeholder} />
            </span>
            <SelectPrimitive.Icon asChild>
              <ChevronDown
                aria-hidden="true"
                className="text-icon-default group-disabled:text-action-disabled-text group-data-[state=open]:rotate-180"
              />
            </SelectPrimitive.Icon>
          </SelectPrimitive.Trigger>
          <SelectPrimitive.Portal>
            <SelectPrimitive.Content
              position="popper"
              sideOffset={4}
              className={cn(
                'z-50 max-h-(--radix-select-content-available-height) w-(--radix-select-trigger-width) animate-popover overflow-y-auto',
                'rounded-md border border-border-default bg-bg-default p-1 shadow-menu',
              )}
            >
              <SelectPrimitive.Viewport>{children}</SelectPrimitive.Viewport>
            </SelectPrimitive.Content>
          </SelectPrimitive.Portal>
        </SelectPrimitive.Root>
      )}
    </FieldShell>
  )
}

type SelectItemProps = ComponentProps<typeof SelectPrimitive.Item>

/**
 * A plain text option. Highlighted (keyboard or pointer) = bg/muted; selected = bg/selected,
 * brand text and a check, as in Menu item / Person (69:1031). The plain one-line item is not
 * drawn in Figma yet (TD-013): it keeps the person item's padding, radius and colours.
 */
export function SelectItem({ className, children, ...props }: SelectItemProps) {
  return (
    <SelectPrimitive.Item
      className={cn(
        'flex min-h-control-lg cursor-default items-center gap-2.5 rounded-sm py-2 pr-2.5 pl-2 type-m-body text-text-primary outline-none select-none desktop:min-h-control-md desktop:type-body',
        'data-highlighted:bg-bg-muted data-[state=checked]:bg-bg-selected data-[state=checked]:text-text-brand',
        'data-disabled:text-action-disabled-text',
        className,
      )}
      {...props}
    >
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator className="ml-auto">
        <Check aria-hidden="true" className="size-4 text-text-brand" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  )
}

/** Group with an overline label, e.g. "Com acesso a Continuos" (69:1033). */
export function SelectGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <SelectPrimitive.Group>
      <SelectPrimitive.Label className="pt-2 pb-1 pl-2.5 type-overline text-text-tertiary">
        {label}
      </SelectPrimitive.Label>
      {children}
    </SelectPrimitive.Group>
  )
}

export function SelectSeparator() {
  return <SelectPrimitive.Separator className="h-px bg-border-default" />
}
