'use client'

import { Mail, Smartphone } from 'lucide-react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useActionState, type ReactNode } from 'react'

import { Banner } from '@/components/states/banner'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { usePushToggle } from '@/features/notifications/push-toggle'

import { completeFirstAccessAction, type FirstAccessState } from './actions'

const INITIAL: FirstAccessState = { status: 'idle' }

/**
 * AC-06 «Como quer ser avisado?» (Figma 167:318). Email alerts are on by default. The approved
 * design change turns the WhatsApp card into push (R1, #96): it saves on its own, as soon as it
 * is switched, and is hidden on a shared device.
 */
export function AlertsForm({
  email,
  push,
  actionBar,
}: {
  email: string
  push: { vapidKey: string } | null
  actionBar: ReactNode
}) {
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

      {push ? <PushChannel vapidKey={push.vapidKey} /> : null}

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

function PushChannel({ vapidKey }: { vapidKey: string }) {
  const t = useTranslations('firstAccess')
  const push = usePushToggle(vapidKey)
  return (
    <Channel icon={<Smartphone />} title={push.title} detail={push.description} wrap>
      <Switch
        checked={push.on}
        disabled={push.disabled}
        onCheckedChange={push.toggle}
        label={push.title}
        stateText={{ on: t('on'), off: t('off') }}
        className="[&>span:first-child]:sr-only"
      />
    </Channel>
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
  wrap = false,
  children,
}: {
  icon: ReactNode
  title: string
  detail: string
  /** Let a long detail wrap (the push card explains its state) instead of truncating. */
  wrap?: boolean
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
        <span
          className={cn('type-body-sm text-text-secondary', wrap ? 'text-pretty' : 'truncate')}
          aria-live={wrap ? 'polite' : undefined}
        >
          {detail}
        </span>
      </span>
      {children}
    </div>
  )
}
