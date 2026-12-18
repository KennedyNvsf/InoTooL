import type { CSSProperties } from 'react'

/**
 * Motion tokens for `motion/react` (Figma Foundations › 06 Motion, 74:2). The same values
 * are CSS variables in app/globals.css; lib/motion.test.ts keeps the two in sync.
 *
 * Rules: frequency decides whether something animates (100+/day: never), ease-out answers
 * the user, exits run faster than entrances, only transform and opacity move.
 */

/** Durations in milliseconds. */
export const duration = {
  instant: 0,
  press: 120,
  tooltip: 125,
  hover: 150,
  micro: 180,
  popover: 180,
  popoverExit: 120,
  dialog: 220,
  dialogExit: 160,
  panel: 260,
  panelExit: 200,
  toast: 300,
  toastExit: 200,
  morph: 300,
  celebrate: 450,
  stagger: 40,
  reduced: 150,
} as const

type CubicBezier = readonly [number, number, number, number]

export const ease = {
  /** Anything entering or responding to the user. */
  out: [0.23, 1, 0.32, 1],
  /** Things moving on screen: tab underline, progress reset. */
  inOut: [0.77, 0, 0.175, 1],
  /** Right panel, tablet sheet, phone push. */
  drawer: [0.32, 0.72, 0, 1],
  /** Toasts, colour cross-fades, hover (CSS `ease`). */
  standard: [0.25, 0.1, 0.25, 1],
} as const satisfies Record<string, CubicBezier>

export const spring = {
  /** Interruptible state: switch knob, sheet release. */
  default: { type: 'spring', duration: 0.35, bounce: 0 },
  /** Drag-to-dismiss settle on touch. */
  gesture: { type: 'spring', duration: 0.45, bounce: 0.15 },
} as const

/** Convert a duration token to seconds, the unit Motion expects. */
export function seconds(milliseconds: number): number {
  return milliseconds / 1000
}

/** With prefers-reduced-motion, movement becomes a 150 ms opacity fade. */
export const reducedMotionTransition = {
  duration: seconds(duration.reduced),
  ease: 'linear',
} as const

/**
 * Its place in a list, for `animate-list-in` (globals.css): items fade up one after another,
 * 40 ms apart, the first time they appear (#81).
 */
export function listItemStyle(index: number): CSSProperties {
  // A CSS custom property is valid on `style`, but React's types list only known properties.
  return { '--list-index': index } as CSSProperties
}
