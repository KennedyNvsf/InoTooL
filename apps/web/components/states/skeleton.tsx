'use client'

import { useEffect, useState } from 'react'

import { cn } from '@/lib/utils'

/** A skeleton only appears when loading takes longer than this, so fast loads never flash. */
export const SKELETON_DELAY_MS = 300

function Bar({ className }: { className: string }) {
  return <span aria-hidden="true" className={cn('block rounded-full bg-bg-muted', className)} />
}

type SkeletonProps = {
  /** The shape of the content it stands in for (Figma Skeleton 160:1361). */
  type: 'row' | 'card' | 'stat'
  /** How many to show, e.g. the rows of a table. */
  count?: number
  /** Announced once instead of the shapes, e.g. «A carregar tarefas». */
  label: string
  className?: string
}

/**
 * Loading placeholder in the shape of the real content (Figma 160:1361): Row (table row),
 * Card (phone task card) or Stat (overview number). Appears after 300 ms; pulses opacity
 * 1 → 0.6 (1.2 s, alternate), still under reduced motion. Bar sizes are the drawn ones.
 * Screen readers hear one "loading" status instead of the shapes.
 */
export function Skeleton({ type, count = 1, label, className }: SkeletonProps) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setVisible(true)
    }, SKELETON_DELAY_MS)
    return () => {
      window.clearTimeout(timer)
    }
  }, [])

  if (!visible) return null

  return (
    <div
      role="status"
      aria-label={label}
      className={cn('flex animate-skeleton flex-col', type !== 'row' && 'gap-4', className)}
    >
      {Array.from({ length: count }, (_, index) => (
        <SkeletonShape key={index} type={type} />
      ))}
    </div>
  )
}

function SkeletonShape({ type }: { type: SkeletonProps['type'] }) {
  if (type === 'row') {
    return (
      <div className="flex h-14 items-center gap-4 border-b border-border-default px-4 py-3">
        <Bar className="h-5 w-20" />
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Bar className="h-2.5 w-full max-w-45" />
          <Bar className="h-2 w-full max-w-30" />
        </span>
        <Bar className="hidden h-2.5 w-24 tablet:block" />
        <Bar className="hidden h-2.5 w-18 tablet:block" />
      </div>
    )
  }

  if (type === 'card') {
    return (
      <div className="flex flex-col gap-2.5 rounded-md border border-border-default bg-bg-default p-4">
        <span className="flex items-start justify-between">
          <Bar className="h-5 w-20" />
          <Bar className="h-2.5 w-12" />
        </span>
        <Bar className="h-3 w-full max-w-55" />
        <Bar className="h-2.5 w-full max-w-35" />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3 rounded-md border border-border-default bg-bg-default p-5">
      <Bar className="h-2.5 w-20" />
      <Bar className="h-7 w-12" />
      <Bar className="h-2 w-full max-w-40" />
    </div>
  )
}
