'use client'

import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useTranslations } from 'next-intl'

import type { HealthState } from '@inotool/domain'

import { duration, ease, reducedMotionTransition, seconds } from '@/lib/motion'
import { cn } from '@/lib/utils'

import { ToneMark } from './tone-mark'
import { HEALTH_MESSAGE_KEY, TONE_BY_HEALTH, TONE_CLASSES, type Tone } from './tone'

/** Morph when the tone changes: colour and shape cross-fade with a 2 px blur (Figma 18:184). */
function useMorph() {
  const reduceMotion = useReducedMotion()
  const transition = reduceMotion
    ? reducedMotionTransition
    : { duration: seconds(duration.morph), ease: ease.standard }
  const blur = reduceMotion ? 'blur(0px)' : 'blur(2px)'
  return {
    initial: { opacity: 0, filter: blur },
    animate: { opacity: 1, filter: 'blur(0px)' },
    exit: { opacity: 0, filter: blur },
    transition,
  }
}

type StatusBadgeProps =
  | {
      /** Machine health; the word comes from the `health` messages. */
      health: HealthState
      tone?: never
      label?: never
      className?: string
    }
  | {
      health?: never
      /** Task states keep the meaning but change the word: Concluída → ok, Agendada → neutral. */
      tone: Tone
      label: string
      className?: string
    }

/**
 * Status badge (Figma 18:184): colour, shape and word together. The 3 px vertical padding is a
 * drawn value without a variable (`docs/guides/design-tokens.md`).
 */
export function StatusBadge(props: StatusBadgeProps) {
  const t = useTranslations('health')
  const morph = useMorph()
  const tone = props.health ? TONE_BY_HEALTH[props.health] : props.tone
  const label = props.health ? t(HEALTH_MESSAGE_KEY[props.health]) : props.label

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full py-[3px] pr-2.5 pl-2 type-label-xs whitespace-nowrap',
        'transition-colors duration-(--duration-morph) ease-standard motion-reduce:duration-(--duration-reduced)',
        TONE_CLASSES[tone],
        props.className,
      )}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={tone} className="inline-flex items-center gap-1.5" {...morph}>
          <ToneMark tone={tone} variant="badge" />
          {label}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

type HealthMarkProps = { health: HealthState; className?: string }

/**
 * The bare health shape for tight spaces (Figma 19:35): sidebar tree, map views. Always next
 * to the machine name; its accessible name is the health word, and a Tooltip can show it on
 * hover.
 */
export function HealthMark({ health, className }: HealthMarkProps) {
  const t = useTranslations('health')
  const morph = useMorph()
  const tone = TONE_BY_HEALTH[health]

  return (
    <span
      role="img"
      aria-label={t(HEALTH_MESSAGE_KEY[health])}
      className={cn('inline-grid size-2.5', className)}
    >
      <AnimatePresence initial={false}>
        <motion.span key={tone} className="col-start-1 row-start-1 flex" {...morph}>
          <ToneMark tone={tone} variant="bare" />
        </motion.span>
      </AnimatePresence>
    </span>
  )
}
