'use client'

import { LogOut } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'
import { toast } from '@/components/ui/toaster'

import { Button } from '@/components/ui/button'
import { RadioCards } from '@/components/ui/radio-cards'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { signOutAction } from '@/features/auth/actions'

import { endOtherSessionsAction, setEmailAlertsAction, setLocaleAction } from './actions'

/** Email alerts switch, saved on change (Figma TC-13 Switch row). */
export function EmailAlertsRow({ initial, last = false }: { initial: boolean; last?: boolean }) {
  const t = useTranslations('profile')
  const [on, setOn] = useState(initial)
  const [, startTransition] = useTransition()

  return (
    <div className={cn('flex items-center gap-3 py-3', !last && 'border-b border-border-default')}>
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
 * Language (Figma Radio option 52:884). Saving updates the profile and the cookie, then the page
 * re-renders in the new language, and the offline page re-caches
 * (features/pwa/offline-cache-sync.tsx).
 */
export function LanguageOptions({ locale }: { locale: 'pt' | 'en' }) {
  const t = useTranslations('profile')
  const router = useRouter()
  const [value, setValue] = useState(locale)
  const [pending, startTransition] = useTransition()

  return (
    <RadioCards
      label={t('language')}
      value={value}
      disabled={pending}
      options={(['pt', 'en'] as const).map((option) => ({
        value: option,
        label: t(`languages.${option}.name`),
        description: t(`languages.${option}.body`),
        lang: option === 'pt' ? 'pt-PT' : 'en',
      }))}
      onChange={(next) => {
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
    />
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
