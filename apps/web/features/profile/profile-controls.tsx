'use client'

import { LogOut } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { RadioGroup } from 'radix-ui'
import { useState, useTransition } from 'react'
import { toast } from '@/components/ui/toaster'

import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { signOutAction } from '@/features/auth/actions'
import { cn } from '@/lib/utils'

import { endOtherSessionsAction, setEmailAlertsAction, setLocaleAction } from './actions'

/** Email alerts switch, saved on change (Figma TC-13 Switch row). */
export function EmailAlertsRow({ initial }: { initial: boolean }) {
  const t = useTranslations('profile')
  const [on, setOn] = useState(initial)
  const [, startTransition] = useTransition()

  return (
    <div className="flex items-center gap-3 border-b border-border-default py-3">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="type-m-label text-text-primary">{t('emailTitle')}</span>
        <span className="type-body-sm text-text-secondary">{t('emailBody')}</span>
      </div>
      <Switch
        label={t('emailTitle')}
        checked={on}
        className="[&>span:first-child]:sr-only"
        onCheckedChange={(next) => {
          setOn(next)
          startTransition(async () => {
            const { ok } = await setEmailAlertsAction(next)
            if (!ok) {
              setOn(!next)
              toast.error(t('saveError'))
            }
          })
        }}
      />
    </div>
  )
}

/**
 * Language (Figma Radio option 52:884): the whole card is the target; arrow keys move between
 * options. Saving updates the profile and the cookie, then the page re-renders in the new
 * language, and the offline page re-caches (features/pwa/offline-cache-sync.tsx).
 */
export function LanguageOptions({ locale }: { locale: 'pt' | 'en' }) {
  const t = useTranslations('profile')
  const router = useRouter()
  const [value, setValue] = useState(locale)
  const [pending, startTransition] = useTransition()

  return (
    <RadioGroup.Root
      aria-label={t('language')}
      value={value}
      disabled={pending}
      className="flex flex-col gap-3"
      onValueChange={(next) => {
        if (next !== 'pt' && next !== 'en') return
        const previous = value
        setValue(next)
        startTransition(async () => {
          const { ok } = await setLocaleAction(next)
          if (ok) router.refresh()
          else {
            setValue(previous)
            toast.error(t('saveError'))
          }
        })
      }}
    >
      {(['pt', 'en'] as const).map((option) => (
        <RadioGroup.Item
          key={option}
          value={option}
          lang={option === 'pt' ? 'pt-PT' : 'en'}
          className={cn(
            'flex items-start gap-3 rounded-md border bg-bg-default p-3 text-left transition-colors duration-(--duration-hover) ease-standard',
            'data-[state=checked]:border-[1.5px] data-[state=checked]:border-border-selected data-[state=checked]:bg-bg-selected',
            'data-[state=unchecked]:border-border-default hover:data-[state=unchecked]:border-border-hover',
          )}
        >
          <span
            aria-hidden="true"
            className="mt-px flex size-4.5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-border-strong in-data-[state=checked]:border-action-primary"
          >
            <RadioGroup.Indicator className="size-2 rounded-full bg-action-primary" />
          </span>
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="type-label text-text-primary">{t(`languages.${option}.name`)}</span>
            <span className="type-body-sm text-text-secondary">
              {t(`languages.${option}.body`)}
            </span>
          </span>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  )
}

export function EndOtherSessionsButton({ others }: { others: number }) {
  const t = useTranslations('profile')
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  if (others === 0) return null
  return (
    <Button
      variant="ghost"
      className="self-start"
      loading={pending}
      onClick={() => {
        startTransition(async () => {
          const { ok } = await endOtherSessionsAction()
          if (ok) {
            toast.success(t('othersEnded'))
            router.refresh()
          } else toast.error(t('saveError'))
        })
      }}
    >
      {t('endOthers')}
    </Button>
  )
}

export function SignOutButton() {
  const t = useTranslations('profile')
  return (
    <Button
      variant="secondary"
      size="lg"
      icon={<LogOut />}
      className="w-full tablet:w-auto tablet:self-start"
      onClick={() => {
        void signOutAction()
      }}
    >
      {t('signOut')}
    </Button>
  )
}
