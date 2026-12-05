'use client'

import { CircleAlert, Link2Off, LogOut, ShieldQuestion } from 'lucide-react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useActionState, type ReactNode } from 'react'

import { Banner } from '@/components/states/banner'
import { Button } from '@/components/ui/button'

import { confirmNotMeAction, type NotMeFormState } from './not-me-actions'

const INITIAL: NotMeFormState = { status: 'idle' }

/**
 * «Não fui eu» (#25): confirm, then N-05 «Sessões terminadas» (Figma 172:119). The confirm step
 * isn't drawn in Figma; it stops mail scanners spending the link by opening it (TD-018).
 */
export function NotMeFlow({ token }: { token: string | null }) {
  const t = useTranslations('notMe')
  const [state, formAction, pending] = useActionState(confirmNotMeAction, INITIAL)

  if (!token || state.status === 'invalid') {
    return (
      <NotMeScreen icon={<Link2Off />} title={t('invalidTitle')} body={t('invalidBody')}>
        <SignInAction label={t('signIn')} />
      </NotMeScreen>
    )
  }

  if (state.status === 'used' || state.status === 'expired') {
    return (
      <NotMeScreen
        icon={<CircleAlert />}
        title={t(state.status === 'used' ? 'usedTitle' : 'expiredTitle')}
        body={t(state.status === 'used' ? 'usedBody' : 'expiredBody')}
      >
        <SignInAction label={t('signIn')} />
      </NotMeScreen>
    )
  }

  if (state.status === 'done') {
    const lead = state.teamLeadName
    return (
      <NotMeScreen
        icon={<LogOut />}
        title={t('doneTitle')}
        body={lead ? t('doneBody', { lead }) : t('doneBodyNoLead')}
        footnote={lead ? t('questions', { lead }) : t('questionsNoLead')}
      >
        <section aria-labelledby="not-me-next" className="flex flex-col gap-3">
          <h2 id="not-me-next" className="type-label text-text-primary">
            {t('nextTitle')}
          </h2>
          <ol className="flex flex-col gap-3">
            {(['step1', 'step2', 'step3'] as const).map((step, index) => (
              <li key={step} className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="flex size-6 shrink-0 items-center justify-center rounded-full border border-border-default type-mono-sm text-text-secondary"
                >
                  {index + 1}
                </span>
                <span className="type-m-body text-text-primary tablet:type-body">{t(step)}</span>
              </li>
            ))}
          </ol>
        </section>
        <SignInAction label={t('signIn')} />
      </NotMeScreen>
    )
  }

  return (
    <NotMeScreen icon={<ShieldQuestion />} title={t('confirmTitle')} body={t('confirmBody')}>
      {state.status === 'error' ? <Banner tone="error" title={t('errorBody')} /> : null}
      <form action={formAction} className="contents">
        <input type="hidden" name="token" value={token} />
        <ActionBar>
          <Button type="submit" size="lg" className="w-full tablet:w-auto" loading={pending}>
            {t('confirmAction')}
          </Button>
          <Button asChild variant="ghost" size="lg" className="w-full tablet:w-auto">
            <Link href="/">{t('confirmCancel')}</Link>
          </Button>
        </ActionBar>
      </form>
    </NotMeScreen>
  )
}

function NotMeScreen({
  icon,
  title,
  body,
  footnote,
  children,
}: {
  icon: ReactNode
  title: string
  body: string
  footnote?: string
  children?: ReactNode
}) {
  const t = useTranslations('notMe')
  return (
    <div className="flex flex-1 flex-col gap-6 px-4 pt-8 pb-6 tablet:px-12 tablet:py-10">
      <span
        aria-hidden="true"
        className="flex size-12 items-center justify-center rounded-full bg-bg-subtle text-icon-default [&_svg]:size-5.5"
      >
        {icon}
      </span>
      <div className="flex flex-col gap-2">
        <p className="type-overline text-text-tertiary">{t('overline')}</p>
        <h1 className="type-m-title text-text-primary tablet:type-title-l">{title}</h1>
        <p className="type-m-body text-text-secondary tablet:type-body">{body}</p>
      </div>
      {children}
      {footnote ? (
        <p className="mt-auto type-body-sm text-text-tertiary tablet:mt-0">{footnote}</p>
      ) : null}
    </div>
  )
}

/** Phone: pinned to the bottom (Figma Action bar 60:1044); tablet and up: inline. */
function ActionBar({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 flex flex-col gap-2 border-t border-border-default bg-bg-default px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.25rem)] tablet:static tablet:flex-row tablet:border-0 tablet:bg-transparent tablet:p-0">
      {children}
    </div>
  )
}

function SignInAction({ label }: { label: string }) {
  return (
    <ActionBar>
      <Button asChild size="lg" className="w-full tablet:w-auto">
        <Link href="/sign-in">{label}</Link>
      </Button>
    </ActionBar>
  )
}
