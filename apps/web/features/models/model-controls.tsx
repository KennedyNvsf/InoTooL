'use client'

import { ChevronRight, Copy, Plus } from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useTransition, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { Select, SelectItem } from '@/components/ui/select'
import { Tabs } from '@/components/ui/tabs'
import { toast } from '@/components/ui/toaster'
import { cn } from '@/lib/utils'

import { duplicateModelAction } from './actions'
import type { ModelTab } from './types'
import { useSettingsHref } from './use-settings-href'

/** «Duplicar»: copies the model's fields and plans as «… (cópia)» and opens the copy. */
export function DuplicateModelButton({
  modelId,
  modelName,
}: {
  modelId: string
  modelName: string
}) {
  const t = useTranslations('models')
  const router = useRouter()
  const hrefWith = useSettingsHref()
  const [duplicating, startDuplicating] = useTransition()

  const duplicate = () => {
    const name = t('copyName', { name: modelName })
    startDuplicating(async () => {
      const result = await duplicateModelAction(modelId, name)
      if (result.ok) {
        toast.success(t('duplicated', { name }))
        router.push(hrefWith({ model: result.id, field: null, edit: null }), { scroll: false })
        router.refresh()
      } else {
        toast.error(result.error === 'duplicate' ? t('errorDuplicate') : t('errorGeneric'))
      }
    })
  }

  return (
    <Button variant="secondary" icon={<Copy />} loading={duplicating} onClick={duplicate}>
      {t('duplicate')}
    </Button>
  )
}

/**
 * Below 1280 px the settings sidebar is hidden, so the model is picked here; the Team Lead also
 * adds a model from here. Hidden on desktop, where the sidebar lists the models.
 */
export function ModelSwitcher({
  models,
  selectedId,
  isLead,
}: {
  models: readonly { id: string; name: string }[]
  selectedId: string
  isLead: boolean
}) {
  const t = useTranslations('models')
  const router = useRouter()
  const hrefWith = useSettingsHref()

  return (
    <div className="flex flex-wrap items-end gap-2 desktop:hidden">
      <Select
        className="min-w-0 flex-1"
        label={t('models')}
        value={selectedId}
        onValueChange={(id) => {
          router.push(hrefWith({ model: id, field: null, edit: null }), { scroll: false })
        }}
      >
        {models.map((model) => (
          <SelectItem key={model.id} value={model.id}>
            {model.name}
          </SelectItem>
        ))}
      </Select>
      {isLead ? (
        <Button variant="secondary" asChild>
          <Link href={hrefWith({ edit: 'new-model', field: null })} scroll={false}>
            <Plus aria-hidden="true" />
            {t('addModel')}
          </Link>
        </Button>
      ) : null}
    </div>
  )
}

/**
 * The model's tabs, with the selected one in the URL (`?tab=`): the header's primary action
 * follows it («Adicionar campo» or «Adicionar plano»), and a link opens the same tab. Switching
 * tab closes any open field or plan.
 */
export function ModelTabs({ value, children }: { value: ModelTab; children: ReactNode }) {
  const router = useRouter()
  const hrefWith = useSettingsHref()
  return (
    <Tabs
      value={value}
      onValueChange={(next) => {
        router.replace(
          hrefWith({ tab: next === 'fields' ? null : next, field: null, plan: null }),
          {
            scroll: false,
          },
        )
      }}
    >
      {children}
    </Tabs>
  )
}

/** A plan row on TL-06: opens the plan in the panel; the open one is marked. */
export function PlanRowLink({
  modelId,
  planId,
  children,
}: {
  modelId: string
  planId: string
  children: ReactNode
}) {
  const hrefWith = useSettingsHref()
  const selected = useSearchParams().get('plan') === planId
  return (
    <Link
      href={hrefWith({ model: modelId, tab: 'plans', plan: planId, field: null, edit: null })}
      scroll={false}
      aria-current={selected ? 'true' : undefined}
      className={cn(
        'flex min-h-16 items-center gap-3 px-3 py-2.5',
        'transition-colors duration-(--duration-hover) ease-standard',
        selected ? 'bg-bg-selected' : 'hover:bg-bg-muted active:bg-bg-pressed',
      )}
    >
      {children}
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-icon-default" />
    </Link>
  )
}
