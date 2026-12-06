'use client'

import { Bolt } from 'lucide-react'
import { useEffect, useState } from 'react'

import { cn } from '@/lib/utils'

/** Waiting only shows when it's noticeable: fast actions finish before the loader appears. */
export const LOADER_DELAY_MS = 300

const SIZES = { sm: 'size-4', md: 'size-6', lg: 'size-12' } as const

type LoaderProps = {
  /** Small 16 (in buttons), Medium 24, Large 48 (full screen). */
  size?: keyof typeof SIZES
  /** Inverse on dark or primary surfaces (e.g. a primary button). */
  tone?: 'brand' | 'inverse'
  /** Show at once instead of after `LOADER_DELAY_MS`. */
  immediate?: boolean
  className?: string
}

/**
 * The InoTooL loader (Figma Loader 204:1578): the logo nut turns 60° like a nut being
 * tightened, rests, turns again (`animate-loader` in globals.css). For app start, sign-in and
 * blocking actions; loading content uses Skeleton. Decorative: the surrounding text or the
 * busy button says that work is in progress.
 */
export function Loader({ size = 'md', tone = 'brand', immediate = false, className }: LoaderProps) {
  const [visible, setVisible] = useState(immediate)

  useEffect(() => {
    if (immediate) return
    const timer = window.setTimeout(() => {
      setVisible(true)
    }, LOADER_DELAY_MS)
    return () => {
      window.clearTimeout(timer)
    }
  }, [immediate])

  if (!visible) return null
  return (
    <Bolt
      aria-hidden="true"
      className={cn(
        'shrink-0 animate-loader [stroke-width:2px]',
        SIZES[size],
        tone === 'brand' ? 'text-text-brand' : 'text-action-primary-text',
        className,
      )}
    />
  )
}
