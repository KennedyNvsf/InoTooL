'use client'

import { DropdownMenu, Popover as PopoverPrimitive } from 'radix-ui'
import type { ComponentProps, ReactNode } from 'react'

import { cn } from '@/lib/utils'

/**
 * Menu surface shared by Menu, Popover and the Select menu (Figma Menu 69:1032): white, 1 px
 * border, 8 px radius, menu shadow, 4 px padding. Scales from its trigger 0.96 → 1 with a fade
 * (180 ms, ease-out) and leaves in 120 ms (`animate-popover`).
 */
export const menuSurfaceClasses =
  'animate-popover z-50 rounded-md border border-border-default bg-bg-default p-1 shadow-menu'

type MenuProps = {
  /** The button that opens the menu (e.g. an IconButton «Mais ações»). */
  trigger: ReactNode
  children: ReactNode
  align?: 'start' | 'center' | 'end'
}

/**
 * Action menu: opens from its trigger; arrow keys move the highlight, Enter chooses, Esc
 * closes and returns focus to the trigger (Radix DropdownMenu).
 */
export function Menu({ trigger, children, align = 'end' }: MenuProps) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align={align}
          sideOffset={4}
          className={cn(menuSurfaceClasses, 'min-w-48')}
        >
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

type MenuItemProps = ComponentProps<typeof DropdownMenu.Item> & {
  icon?: ReactNode
  /** Removes or voids something: red text. */
  destructive?: boolean
}

/** Same row as a Select item (TD-013): highlighted = bg/muted. */
export function MenuItem({
  icon,
  destructive = false,
  className,
  children,
  ...props
}: MenuItemProps) {
  return (
    <DropdownMenu.Item
      className={cn(
        'flex min-h-control-lg cursor-default items-center gap-2.5 rounded-sm py-2 pr-2.5 pl-2 type-m-body outline-none select-none desktop:min-h-control-md desktop:type-body',
        'data-disabled:text-action-disabled-text data-highlighted:bg-bg-muted [&_svg]:size-4 [&_svg]:shrink-0',
        destructive
          ? 'text-status-danger-fg [&_svg]:text-status-danger-fg'
          : 'text-text-primary [&_svg]:text-icon-default',
        className,
      )}
      {...props}
    >
      {/* With asChild the child (e.g. a Link) is the item and brings its own icon. */}
      {props.asChild ? (
        children
      ) : (
        <>
          {icon}
          {children}
        </>
      )}
    </DropdownMenu.Item>
  )
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return (
    <DropdownMenu.Label className="pt-2 pb-1 pl-2.5 type-overline text-text-tertiary">
      {children}
    </DropdownMenu.Label>
  )
}

export function MenuSeparator() {
  return <DropdownMenu.Separator className="my-1 h-px bg-border-default" />
}

type PopoverProps = {
  trigger: ReactNode
  children: ReactNode
  /** Accessible name for the popover's content. */
  label: string
  align?: 'start' | 'center' | 'end'
}

/**
 * Popover: free content (a filter form, a detail) anchored to its trigger, on the menu surface.
 * Focus moves inside on open and back to the trigger on close; Esc closes it.
 */
export function Popover({ trigger, children, label, align = 'start' }: PopoverProps) {
  return (
    <PopoverPrimitive.Root>
      <PopoverPrimitive.Trigger asChild>{trigger}</PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          aria-label={label}
          align={align}
          sideOffset={4}
          className={cn(menuSurfaceClasses, 'w-72 p-4 outline-none')}
        >
          {children}
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  )
}
