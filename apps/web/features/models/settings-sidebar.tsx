'use client'

import { Plus } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'

import { cn } from '@/lib/utils'

export type SidebarModel = { id: string; name: string; machines: number }

const rowClasses =
  'flex h-8 w-full items-center gap-2 rounded-sm px-2 type-body-dense transition-colors duration-(--duration-hover) ease-standard'

function Row({
  href,
  label,
  count,
  current,
}: {
  href: Route
  label: string
  count?: number
  current: boolean
}) {
  return (
    <li>
      <Link
        href={href}
        aria-current={current ? 'page' : undefined}
        className={cn(
          rowClasses,
          current ? 'bg-bg-selected text-text-brand' : 'text-text-primary hover:bg-bg-muted',
        )}
      >
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {count === undefined ? null : (
          <span
            className={cn('type-mono-sm', current ? 'text-text-secondary' : 'text-text-tertiary')}
          >
            {count}
          </span>
        )}
      </Link>
    </li>
  )
}

/**
 * Definições sidebar (Figma TL-05 88:1730), desktop: the settings sections, then every machine
 * model with its machine count. Notificações and Sessão e segurança live on the profile (#28).
 */
export function SettingsSidebar({
  models,
  sectorCount,
  canAdd,
}: {
  models: readonly SidebarModel[]
  sectorCount: number
  /** The Team Lead adds a model from the foot of the list (Figma draws no entry point, TD-027). */
  canAdd: boolean
}) {
  const t = useTranslations('models')
  const pathname = usePathname()
  const params = useSearchParams()
  const onModels = pathname.endsWith('/models') // also the dev preview
  const selected = params.get('model') ?? models[0]?.id

  return (
    <nav
      aria-label={t('settingsNav')}
      className="hidden w-sidebar shrink-0 overflow-y-auto border-r border-border-default px-2 py-4 desktop:block"
    >
      <h2 className="px-2 pb-2 type-overline text-text-tertiary">{t('settings')}</h2>
      <ul className="flex flex-col gap-0.5">
        <Row href="/sectors" label={t('sectorsAreas')} count={sectorCount} current={false} />
        <Row
          href="/settings/models"
          label={t('machineModels')}
          count={models.length}
          current={false}
        />
        <Row href="/profile" label={t('notifications')} current={false} />
        <Row href="/profile" label={t('session')} current={false} />
      </ul>
      {models.length > 0 ? (
        <>
          <h2 className="px-2 pt-4 pb-2 type-overline text-text-tertiary">{t('models')}</h2>
          <ul className="flex flex-col gap-0.5">
            {models.map((model) => (
              <Row
                key={model.id}
                href={`/settings/models?model=${model.id}` as Route}
                label={model.name}
                count={model.machines}
                current={onModels && model.id === selected}
              />
            ))}
          </ul>
        </>
      ) : null}
      {canAdd ? (
        <Link
          href={'/settings/models?edit=new-model'}
          scroll={false}
          className={cn(rowClasses, 'mt-2 text-text-secondary hover:bg-bg-muted')}
        >
          <Plus aria-hidden="true" className="size-4 shrink-0" />
          {t('addModel')}
        </Link>
      ) : null}
    </nav>
  )
}
