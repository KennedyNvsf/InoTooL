import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

/**
 * Neutral label for roles and sector access (Figma Tag 52:862). Not a status: no health colours.
 * Brand = a sector the person can log and edit in.
 */
export function Tag({
  tone = 'neutral',
  children,
}: {
  tone?: 'neutral' | 'brand'
  children: ReactNode
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-xs px-2 py-0.5 type-label-xs whitespace-nowrap',
        tone === 'brand'
          ? 'border border-border-selected bg-bg-selected text-text-brand'
          : 'bg-bg-muted text-text-secondary',
      )}
    >
      {children}
    </span>
  )
}
