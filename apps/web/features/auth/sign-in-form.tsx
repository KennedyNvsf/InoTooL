'use client'

import { IdCard } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useActionState, useEffect, useRef, useState } from 'react'

import { Banner, BannerPresence } from '@/components/states/banner'
import { useOnline } from '@/components/states/offline-banner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { formatTime } from '@/lib/format'

import { signInAction, type SignInFormState } from './actions'

const INITIAL: SignInFormState = { status: 'idle', email: '' }

/**
 * The time sign-in unlocks, while it's still in the future (Figma 166:159: «Entrar» disabled with
 * the time it returns). A timer re-renders when the pause lifts.
 */
function useLockedUntil(state: SignInFormState): Date | null {
  const retryAfter = state.status === 'locked' ? state.retryAfter : null
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!retryAfter) return
    const timer = window.setTimeout(
      () => {
        setNow(Date.now())
      },
      Math.max(0, new Date(retryAfter).getTime() - Date.now()),
    )
    return () => {
      window.clearTimeout(timer)
    }
  }, [retryAfter])

  if (!retryAfter) return null
  const until = new Date(retryAfter)
  return until.getTime() > now ? until : null
}

/**
 * Sign-in form (Figma AC-01/AC-02/AC-04). Posts to `signInAction`, so it works before JavaScript
 * loads; the server validates everything. Errors follow Figma 166:159: never which field is
 * wrong, both fields red, the typed email kept, focus on the first field, announced.
 */
export function SignInForm({ next, locale }: { next?: string; locale: 'pt' | 'en' }) {
  const t = useTranslations('auth')
  const [state, formAction, pending] = useActionState(signInAction, INITIAL)
  const online = useOnline()
  const lockedUntil = useLockedUntil(state)
  const emailRef = useRef<HTMLInputElement>(null)
  const formRef = useRef<HTMLFormElement>(null)

  // Focus the first field after a failed attempt, so keyboard and screen-reader users land on it.
  useEffect(() => {
    if (state.status === 'invalid' || state.status === 'deactivated') emailRef.current?.focus()
  }, [state])

  const fieldMessage =
    state.status === 'invalid'
      ? t('invalid')
      : state.status === 'deactivated'
        ? t('deactivated')
        : lockedUntil
          ? t('locked', { time: formatTime(lockedUntil, locale) })
          : undefined

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-5" noValidate>
      <BannerPresence>
        {!online ? (
          <Banner
            key="offline"
            tone="offline"
            title={t('offlineTitle')}
            description={t('offlineBody')}
          />
        ) : state.status === 'unavailable' ? (
          <Banner
            key="unavailable"
            tone="error"
            title={t('unavailableTitle')}
            description={t('unavailableBody')}
            action={{
              label: t('retry'),
              onClick: () => {
                formRef.current?.requestSubmit()
              },
            }}
          />
        ) : null}
      </BannerPresence>

      {next ? <input type="hidden" name="next" value={next} /> : null}

      <Input
        ref={emailRef}
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        autoCapitalize="none"
        spellCheck={false}
        required
        label={t('email')}
        placeholder={t('emailPlaceholder')}
        defaultValue={state.email}
        invalid={state.status === 'invalid'}
        disabled={pending}
      />
      <Input
        name="workId"
        autoComplete="off"
        required
        label={t('workId')}
        icon={<IdCard />}
        helper={t('workIdHelper')}
        error={fieldMessage}
        invalid={state.status === 'invalid'}
        disabled={pending}
      />
      <Checkbox name="keepSignedIn" value="on" label={t('keepSignedIn')} disabled={pending} />

      {/* On phones «Entrar» sits in the action bar at the bottom (Figma AC-04, Action bar 60:1044). */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border-default bg-bg-default px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.25rem)] tablet:static tablet:border-0 tablet:bg-transparent tablet:p-0">
        <Button
          type="submit"
          size="lg"
          className="w-full"
          loading={pending}
          disabled={lockedUntil !== null || !online}
        >
          {pending ? t('signingIn') : t('submit')}
        </Button>
      </div>
    </form>
  )
}
