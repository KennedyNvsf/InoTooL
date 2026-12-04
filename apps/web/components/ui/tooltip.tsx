'use client'

import { Tooltip as TooltipPrimitive } from 'radix-ui'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

/**
 * First hover waits 400 ms (Figma 74:2 Motion); moving to a neighbour within 300 ms shows it at
 * once (Radix's skip delay), so scanning a row of icon buttons doesn't wait each time.
 */
export const TOOLTIP_DELAY_MS = 400

/** One provider near the root shares the delay between all tooltips. */
export function TooltipProvider({ children }: { children: ReactNode }) {
  return (
    <TooltipPrimitive.Provider delayDuration={TOOLTIP_DELAY_MS}>
      {children}
    </TooltipPrimitive.Provider>
  )
}

type TooltipProps = {
  /** Short text; never the only place important information appears. */
  content: string
  children: ReactNode
  side?: 'top' | 'right' | 'bottom' | 'left'
}

/**
 * Tooltip for icon buttons, health marks and avatars. Not drawn in Figma yet (TD-013): built
 * from the inverse surface and the label-xs style, fading and scaling in over the 125 ms
 * `tooltip` duration. Touch devices have no hover; anything a tooltip says must also be
 * reachable another way (the icon button's aria-label, the badge's word).
 */
export function Tooltip({ content, children, side = 'top' }: TooltipProps) {
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          sideOffset={4}
          className={cn(
            'z-50 animate-popover [--duration-popover-exit:var(--duration-tooltip)] [--duration-popover:var(--duration-tooltip)]',
            'rounded-sm bg-bg-inverse px-2 py-1 type-label-xs text-text-inverse',
          )}
        >
          {content}
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  )
}
