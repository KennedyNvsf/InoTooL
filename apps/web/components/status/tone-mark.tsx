import Image, { type StaticImageData } from 'next/image'

import { cn } from '@/lib/utils'

import badgeNeutralSvg from './marks/badge-neutral.svg'
import badgeOkSvg from './marks/badge-ok.svg'
import badgeWarningSvg from './marks/badge-warning.svg'
import markNeutralSvg from './marks/neutral.svg'
import markOkSvg from './marks/ok.svg'
import markWarningSvg from './marks/warning.svg'
import type { Tone } from './tone'

// Next.js types `*.svg` imports as `any` (to leave room for SVGR); they are static images.
const marks = {
  bare: {
    ok: markOkSvg as StaticImageData,
    warning: markWarningSvg as StaticImageData,
    neutral: markNeutralSvg as StaticImageData,
  },
  badge: {
    ok: badgeOkSvg as StaticImageData,
    warning: badgeWarningSvg as StaticImageData,
    neutral: badgeNeutralSvg as StaticImageData,
  },
}

/**
 * The tone's shape, exported from Figma (`docs/guides/images.md`): circle, triangle and ring as
 * SVG files; the danger square is a 1.5 px-rounded box in status/danger/dot (Figma 18:179).
 *
 * - `badge`: the 8 px mark inside Status badge (18:184); the triangle sits in a 10 × 9 box.
 * - `bare`: the 10 px Health mark (19:35) for tight spaces.
 */
export function ToneMark({ tone, variant }: { tone: Tone; variant: 'badge' | 'bare' }) {
  if (tone === 'danger') {
    return (
      <span
        aria-hidden="true"
        className={cn(
          'flex shrink-0 items-center justify-center',
          variant === 'bare' ? 'size-2.5' : 'size-2',
        )}
      >
        <span className="size-2 rounded-[1.5px] bg-status-danger-dot" />
      </span>
    )
  }

  if (variant === 'bare') {
    const src = marks.bare[tone]
    return <Image src={src} alt="" aria-hidden="true" width={10} height={10} className="shrink-0" />
  }

  if (tone === 'warning') {
    // Figma places the 7 × 5.9 triangle inside a 10 × 9 box (18:176).
    return (
      <span aria-hidden="true" className="relative h-[9px] w-2.5 shrink-0">
        <Image
          src={marks.badge.warning}
          alt=""
          className="absolute top-[9.47%] right-[14.98%] bottom-1/4 left-[14.98%] size-auto"
        />
      </span>
    )
  }

  const src = marks.badge[tone]
  return <Image src={src} alt="" aria-hidden="true" width={8} height={8} className="shrink-0" />
}
