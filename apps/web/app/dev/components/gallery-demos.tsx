'use client'

import { Bell, Plus, X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

import type { HealthState } from '@inotool/domain'

import { HealthMark, StatusBadge } from '@/components/status/status-badge'
import { Button, IconButton } from '@/components/ui/button'
import { Select, SelectGroup, SelectItem, SelectSeparator } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Tooltip } from '@/components/ui/tooltip'
import { SHARED_IDLE_MS } from '@/features/auth/shared-session'
import { SharedSessionStatus } from '@/features/auth/shared-session-status'
import { SharedSessionPreview } from '@/features/auth/shared-session-timer'

/** Interactive parts of the dev gallery: things that need state to show their behaviour. */

export function LoadingButtonDemo() {
  const t = useTranslations('gallery')
  const [loading, setLoading] = useState(false)

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button loading={loading}>{loading ? t('saving') : t('primary')}</Button>
      <Button
        variant="secondary"
        onClick={() => {
          setLoading((value) => !value)
        }}
      >
        {t('toggleLoading')}
      </Button>
    </div>
  )
}

export function IconButtonDemo() {
  const t = useTranslations('gallery')

  return (
    <div className="flex items-center gap-2">
      <Tooltip content={t('notifications')}>
        <IconButton label={t('notifications')} icon={<Bell />} />
      </Tooltip>
      <Tooltip content={t('close')}>
        <IconButton label={t('close')} icon={<X />} size="sm" />
      </Tooltip>
      <Button variant="ghost" icon={<Plus />}>
        {t('add')}
      </Button>
    </div>
  )
}

export function SelectDemo() {
  const t = useTranslations('gallery')

  return (
    <div className="grid gap-6 tablet:grid-cols-2">
      <Select
        label={t('technicianLabel')}
        helper={t('technicianHelper')}
        placeholder={t('technicianPlaceholder')}
        defaultValue="jf"
      >
        <SelectGroup label={t('withAccess')}>
          <SelectItem value="jf">J. Ferreira</SelectItem>
          <SelectItem value="sp">S. Pinto</SelectItem>
          <SelectItem value="rc">R. Costa</SelectItem>
        </SelectGroup>
        <SelectSeparator />
        <SelectGroup label={t('others')}>
          <SelectItem value="am">A. Martins</SelectItem>
          <SelectItem value="ta">T. Alves</SelectItem>
        </SelectGroup>
      </Select>
      <Select label={t('technicianLabel')} placeholder={t('technicianPlaceholder')} disabled>
        <SelectItem value="jf">J. Ferreira</SelectItem>
      </Select>
    </div>
  )
}

export function SwitchDemo() {
  const t = useTranslations('gallery')
  const stateText = { on: t('on'), off: t('off') }

  return (
    <div className="flex max-w-panel flex-col">
      <Switch label={t('pushLabel')} stateText={stateText} defaultChecked />
      <Switch label={t('emailAlerts')} stateText={stateText} />
      <Switch label={t('emailAlerts')} stateText={stateText} defaultChecked disabled />
    </div>
  )
}

const HEALTH_CYCLE: readonly HealthState[] = ['ok', 'due_soon', 'overdue', 'no_plan']

export function StatusDemo() {
  const t = useTranslations('gallery')
  const [index, setIndex] = useState(0)
  const health = HEALTH_CYCLE[index % HEALTH_CYCLE.length] ?? 'ok'

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        {HEALTH_CYCLE.map((state) => (
          <StatusBadge key={state} health={state} />
        ))}
        <StatusBadge tone="ok" label={t('completed')} />
        <StatusBadge tone="neutral" label={t('scheduled')} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex items-center gap-2 type-mono-strong text-text-primary">
          <HealthMark health={health} />
          {t('machine')}
        </span>
        <StatusBadge health={health} />
        <Button
          variant="secondary"
          size="md"
          onClick={() => {
            setIndex((value) => value + 1)
          }}
        >
          {t('nextState')}
        </Button>
      </div>
    </div>
  )
}

export function TabsDemo() {
  const t = useTranslations('gallery')
  const tabs = ['tabSummary', 'tabPlans', 'tabGuides', 'tabHistory', 'tabNotes'] as const

  return (
    <Tabs defaultValue="tabHistory">
      <TabsList aria-label={t('tabs')} className="overflow-x-auto">
        {tabs.map((tab) => (
          <TabsTrigger key={tab} value={tab}>
            {t(tab)}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabs.map((tab) => (
        <TabsContent key={tab} value={tab} className="pt-4 type-body text-text-secondary">
          {t('tabPanel', { tab: t(tab) })}
        </TabsContent>
      ))}
    </Tabs>
  )
}

/** Shared-device part of the top bar (#26): calm, then the countdown in the last minutes. */
export function SharedSessionDemo() {
  return (
    <div className="flex flex-col gap-3">
      {[14 * 60_000, 4 * 60_000].map((remaining) => (
        <div
          key={remaining}
          className="flex min-h-topbar flex-wrap items-center justify-end gap-3 rounded-md border border-border-default px-4 py-1.5"
        >
          <SharedSessionPreview idleMs={SHARED_IDLE_MS} remaining={remaining}>
            <SharedSessionStatus />
          </SharedSessionPreview>
        </div>
      ))}
    </div>
  )
}
