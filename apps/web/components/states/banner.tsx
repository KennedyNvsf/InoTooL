'use client'

import { Check, TriangleAlert, WifiOff, X } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'

import { IconButton } from '@/components/ui/button'
import { duration, ease, reducedMotionTransition, seconds } from '@/lib/motion'
import { cn } from '@/lib/utils'

export type BannerTone = 'info' | 'warning' | 'error' | 'success' | 'offline'

const TONE_CLASSES: Record<BannerTone, { box: string; title: string; text: string; icon: string }> =
  {
    info: {
      box: 'bg-bg-selected',
      title: 'text-text-brand',
      text: 'text-text-primary',
      icon: 'text-text-brand',
    },
    warning: {
      box: 'bg-status-warning-bg',
      title: 'text-status-warning-fg',
      text: 'text-text-primary',
      icon: 'text-status-warning-fg',
    },
    error: {
      box: 'bg-status-danger-bg',
      title: 'text-status-danger-fg',
      text: 'text-text-primary',
      icon: 'text-status-danger-fg',
    },
    success: {
      box: 'bg-status-ok-bg',
      title: 'text-status-ok-fg',
      text: 'text-text-primary',
      icon: 'text-status-ok-fg',
    },
    offline: {
      box: 'bg-bg-inverse',
      title: 'text-text-inverse',
      text: 'text-text-inverse opacity-80',
      icon: 'text-text-inverse',
    },
  }

/** Info has no default icon: it depends on the message (clock for «Sessão terminada»). */
const DEFAULT_ICON: Record<Exclude<BannerTone, 'info'>, ReactNode> = {
  warning: <TriangleAlert />,
  error: <TriangleAlert />,
  success: <Check />,
  offline: <WifiOff />,
}

type BannerAction = { label: string; onClick: () => void }

/** A close button (44 px touch target on phones), for banners the person can put away. */
type BannerDismiss = { label: string; onDismiss: () => void }

type BannerProps = {
  title: string
  description?: string
  action?: BannerAction
  dismiss?: BannerDismiss
  className?: string
} & ({ tone: 'info'; icon: ReactNode } | { tone: Exclude<BannerTone, 'info'>; icon?: ReactNode })

/**
 * Inline message about a whole page or list (Figma Banner 160:1418): colour + icon + words.
 * Announced with role="status" (role="alert" for errors). Slides down 8 px and fades in
 * (180 ms, ease-out) and leaves in 120 ms; wrap banners in `BannerPresence` so they never
 * animate on page load. Reduced motion: opacity only.
 */
export function Banner({
  tone,
  title,
  description,
  icon,
  action,
  dismiss,
  className,
}: BannerProps) {
  const classes = TONE_CLASSES[tone]
  const reduceMotion = useReducedMotion()

  return (
    <motion.div
      role={tone === 'error' ? 'alert' : 'status'}
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
      animate={{
        opacity: 1,
        y: 0,
        transition: reduceMotion
          ? reducedMotionTransition
          : { duration: seconds(duration.popover), ease: ease.out },
      }}
      exit={{
        opacity: 0,
        transition: reduceMotion
          ? reducedMotionTransition
          : { duration: seconds(duration.popoverExit), ease: ease.out },
      }}
      className={cn('flex items-start gap-3 rounded-md px-4 py-3', classes.box, className)}
    >
      <span aria-hidden="true" className={cn('flex shrink-0 pt-0.5 [&_svg]:size-4', classes.icon)}>
        {icon ?? (tone === 'info' ? null : DEFAULT_ICON[tone])}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className={cn('type-label-sm', classes.title)}>{title}</p>
        {description ? <p className={cn('type-body-sm', classes.text)}>{description}</p> : null}
      </div>
      {action ? (
        <button
          type="button"
          onClick={action.onClick}
          className={cn(
            'min-h-control-lg shrink-0 rounded-sm border px-2.5 py-1 type-label-sm desktop:min-h-0',
            'transition-colors duration-(--duration-hover) ease-standard',
            tone === 'offline'
              ? 'border-inverse-control text-text-inverse hover:bg-inverse-control'
              : 'border-border-strong bg-bg-default text-text-primary hover:bg-action-secondary-hover',
          )}
        >
          {action.label}
        </button>
      ) : null}
      {dismiss ? (
        <IconButton
          label={dismiss.label}
          icon={<X />}
          onClick={dismiss.onDismiss}
          className={cn(
            '-my-1.5 -mr-2 shrink-0',
            tone === 'offline' ? 'text-text-inverse hover:bg-inverse-control' : classes.icon,
          )}
        />
      ) : null}
    </motion.div>
  )
}

/**
 * Wrap the place where banners appear: a banner present on first render shows at once; one
 * that appears later slides in, and one that goes away fades out.
 */
export function BannerPresence({ children }: { children: ReactNode }) {
  return <AnimatePresence initial={false}>{children}</AnimatePresence>
}
