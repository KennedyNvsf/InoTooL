'use client'

import { Mail, Smartphone } from 'lucide-react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useActionState, type ReactNode } from 'react'

import { Banner } from '@/components/states/banner'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'

import { completeFirstAccessAction, type FirstAccessState } from './actions'

const INITIAL: FirstAccessState = { status: 'idle' }

/**
 * AC-06 «Como quer ser avisado?» (Figma 167:318). Email alerts are on by default. The approved
 * design change turns the WhatsApp card into push; push arrives in M4, so its card shows that
 * and its switch is off and disabled (TD-020).
 */
export function AlertsForm({ email, actionBar }: { email: string; actionBar: ReactNode }) {
  const t = useTranslations('firstAccess')
  const [state, formAction, pending] = useActionState(completeFirstAccessAction, INITIAL)

  return (
    <form action={formAction} className="flex flex-1 flex-col gap-5">
      {state.status === 'error' ? <Banner tone="error" title={t('saveError')} /> : null}

      <Channel icon={<Mail />} title={t('emailChannel')} detail={email}>
        <Switch
          name="emailEnabled"
          value="on"
          defaultChecked
          label={t('emailChannel')}
          stateText={{ on: t('on'), off: t('off') }}
          className="[&>span:first-child]:sr-only"
        />
      </Channel>

      <Channel icon={<Smartphone />} title={t('pushChannel')} detail={t('pushSoon')}>
        <Switch
          disabled
          checked={false}
          label={t('pushChannel')}
          stateText={{ on: t('on'), off: t('off') }}
          className="[&>span:first-child]:sr-only"
        />
        <p className="col-span-full type-body-sm text-text-secondary">{t('pushSoonBody')}</p>
      </Channel>

      <p className="mt-auto flex items-center gap-2.5 rounded-sm bg-bg-subtle px-3 py-2.5 type-body-sm text-text-secondary">
        <Smartphone aria-hidden="true" className="size-4 shrink-0 text-icon-default" />
        {t('tip')}
      </p>

      <div className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t border-border-default bg-bg-default px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.25rem)] tablet:static tablet:justify-end tablet:border-0 tablet:bg-transparent tablet:p-0">
        {actionBar}
        <Button type="submit" size="lg" className="flex-1 tablet:flex-none" loading={pending}>
          {t('start')}
        </Button>
      </div>
    </form>
  )
}

export function BackLink({ label }: { label: string }) {
  return (
    <Button asChild variant="ghost" size="lg">
      <Link href="/first-access">{label}</Link>
    </Button>
  )
}

function Channel({
  icon,
  title,
  detail,
  children,
}: {
  icon: ReactNode
  title: string
  detail: string
  children: ReactNode
}) {
  return (
    <div className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-4 rounded-md border border-border-default px-4 py-3.5">
      <span
        aria-hidden="true"
        className="flex size-9 items-center justify-center rounded-sm bg-bg-subtle text-icon-default [&_svg]:size-4.5"
      >
        {icon}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="type-m-label text-text-primary">{title}</span>
        <span className="truncate type-body-sm text-text-secondary">{detail}</span>
      </span>
      {children}
    </div>
  )
}
