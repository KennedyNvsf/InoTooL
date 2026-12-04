import { Inbox, SearchX } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

type EmptyStateProps = {
  /** Outline icon in a soft colour; no illustrations (Figma States 168:867). Defaults to inbox. */
  icon?: ReactNode
  /** What is missing, in plain words: «Ainda não há máquinas neste setor». */
  title: string
  /** Why it matters and what to do next, or who can do it (a Consulta viewer gets no action). */
  description: string
  /**
   * The one action that fixes it, only if this person may take it (Team Lead sees «Adicionar
   * máquina»; a técnico sees no button).
   */
  action?: ReactNode
  className?: string
}

/**
 * Empty state (Figma 160:1330): never a dead end. Enters with a 150 ms fade, no movement.
 * The 22 px icon in a 48 px badge and the 4 px spacer are the drawn values.
 */
export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'mx-auto flex max-w-100 animate-fade-in flex-col items-center gap-3 px-4 py-8 text-center',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="mb-1 flex size-12 items-center justify-center rounded-full border border-border-default bg-bg-subtle text-icon-default [&_svg]:size-[22px]"
      >
        {icon ?? <Inbox />}
      </span>
      <h2 className="type-heading text-text-primary">{title}</h2>
      <p className="type-body text-text-secondary">{description}</p>
      {action ? <div className="pt-2">{action}</div> : null}
    </div>
  )
}

type NoResultsProps = {
  title: string
  description: string
  /** «Limpar filtros» button; an empty filter result is not an empty list (168:864). */
  clearAction: ReactNode
  className?: string
}

/** A filter that matches nothing: «Nenhum resultado» with «Limpar filtros» instead of an add action. */
export function NoResults({ title, description, clearAction, className }: NoResultsProps) {
  return (
    <EmptyState
      icon={<SearchX />}
      title={title}
      description={description}
      action={clearAction}
      className={className}
    />
  )
}
