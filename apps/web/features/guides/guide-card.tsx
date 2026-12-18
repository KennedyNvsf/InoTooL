import { ArrowUpRight, CirclePlay, FileText } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'

import { cn } from '@/lib/utils'

import type { GuideKind } from './types'

/** Where a card leads: the guide open in the panel on Guias, keeping any filter. */
export function guideHref(guideId: string, filters?: URLSearchParams): Route {
  const params = new URLSearchParams(filters)
  params.set('guide', guideId)
  return `/guides?${params.toString()}` as Route
}

/**
 * A guide's PDF or video (Figma TL-10 161:3246, «Guias do plano» on TL-06 155:2007): the kind's
 * icon, the title, a mono line («PDF · 1,1 MB», «Vídeo · YouTube»), and ↗. The whole card is the
 * link. No hooks, so server and client screens both use it.
 */
export function GuideCard({
  href,
  kind,
  title,
  meta,
  selected = false,
  className,
}: {
  href: Route
  kind: GuideKind
  title: string
  meta: string
  selected?: boolean
  className?: string
}) {
  const Icon = kind === 'pdf' ? FileText : CirclePlay
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={selected ? 'true' : undefined}
      className={cn(
        'flex min-h-18 items-center gap-3 rounded-md border border-border-default px-4 py-3 transition-colors duration-(--duration-hover) ease-standard',
        selected ? 'bg-bg-selected' : 'bg-bg-default hover:bg-bg-subtle active:bg-bg-pressed',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="flex size-10 shrink-0 items-center justify-center rounded-sm bg-bg-subtle text-icon-default [&_svg]:size-5"
      >
        <Icon />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="type-body break-words text-text-primary">{title}</span>
        <span
          className={cn('type-mono-sm', selected ? 'text-text-secondary' : 'text-text-tertiary')}
        >
          {meta}
        </span>
      </span>
      <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-icon-default" />
    </Link>
  )
}
