'use client'

import { LoaderCircle } from 'lucide-react'
import { useEffect, useState } from 'react'

import { cn } from '@/lib/utils'

/**
 * A spinner only appears when waiting is noticeable: fast actions finish before it shows, so
 * the button doesn't flicker. Value from ticket #5; not yet a Figma motion token (TD-013).
 */
export const SPINNER_DELAY_MS = 300

type SpinnerProps = {
  className?: string
  /** Show at once instead of after `SPINNER_DELAY_MS`. */
  immediate?: boolean
}

/**
 * Lucide `loader-circle` (Figma Icons 16:3) turning. With reduced motion it doesn't turn;
 * the button's busy state and label still say that work is in progress.
 */
export function Spinner({ className, immediate = false }: SpinnerProps) {
  const [visible, setVisible] = useState(immediate)

  useEffect(() => {
    if (immediate) return
    const timer = window.setTimeout(() => {
      setVisible(true)
    }, SPINNER_DELAY_MS)
    return () => {
      window.clearTimeout(timer)
    }
  }, [immediate])

  if (!visible) return null
  return (
    <LoaderCircle
      aria-hidden="true"
      className={cn('animate-spin motion-reduce:animate-none', className)}
    />
  )
}
