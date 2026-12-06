'use client'

import { Slot } from 'radix-ui'
import type { ComponentProps, ReactNode } from 'react'

import { cn } from '@/lib/utils'

import {
  buttonVariants,
  iconButtonVariants,
  type ButtonVariantProps,
  type IconButtonVariantProps,
} from './button-variants'
import { Loader } from './loader'

type ButtonProps = ComponentProps<'button'> &
  ButtonVariantProps & {
    /** Leading icon, e.g. `<Plus />` from lucide-react. Sized by the button. */
    icon?: ReactNode
    /**
     * Work in progress: the button is busy and ignores clicks, keeps its label (so its width
     * doesn't jump) and shows the loader after 300 ms in place of the icon.
     */
    loading?: boolean
    /** Render the child element (e.g. a `Link`) with button styles instead of a `<button>`. */
    asChild?: boolean
  }

/**
 * Button (Figma Actions 17:2). One primary per view or panel; destructive only for
 * irreversible actions, usually in a confirmation dialog.
 */
export function Button({
  className,
  variant,
  size,
  icon,
  loading = false,
  asChild = false,
  type = 'button',
  children,
  disabled,
  ...props
}: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size }), className)

  if (asChild) {
    return (
      <Slot.Root className={classes} {...props}>
        {children}
      </Slot.Root>
    )
  }

  return (
    <button
      type={type}
      className={classes}
      disabled={disabled}
      aria-busy={loading || undefined}
      aria-disabled={loading || undefined}
      {...props}
      // A busy button must not act again, including submitting its form.
      onClick={
        loading
          ? (event) => {
              event.preventDefault()
            }
          : props.onClick
      }
    >
      {loading ? (
        <Loader
          size="sm"
          tone={variant === 'secondary' || variant === 'ghost' ? 'brand' : 'inverse'}
        />
      ) : (
        icon
      )}
      {children}
    </button>
  )
}

type IconButtonProps = Omit<ComponentProps<'button'>, 'aria-label' | 'children'> &
  IconButtonVariantProps & {
    /** Accessible name, required: the button has no visible text (Figma 17:239). */
    label: string
    icon: ReactNode
  }

/** Icon-only ghost button for the top bar, rows and panel headers. */
export function IconButton({
  className,
  size,
  label,
  icon,
  type = 'button',
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      className={cn(iconButtonVariants({ size }), className)}
      {...props}
    >
      {icon}
    </button>
  )
}
