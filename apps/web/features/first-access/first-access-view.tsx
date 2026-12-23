import { BookOpen, Clock, ListChecks, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { DetailRow } from '@/components/ui/detail-row'
import type { CurrentPerson } from '@/lib/auth/current-person'

import { AlertsForm, BackLink } from './alerts-form'

const CAN_ICONS: readonly [LucideIcon, LucideIcon, LucideIcon] = [ListChecks, BookOpen, Clock]

export type FirstAccessDetails = {
  step: 1 | 2
  fullName: string
  initials: string
  role: CurrentPerson['role']
  email: string
  workIdLast4: string
  /** Sector names, comma-separated, or the «all» / «none yet» wording. */
  sectors: string
  /** Team Lead name(s), or null when there is none yet. */
  lead: string | null
  /** This browser signed in as a shared device: no push card (brief §11). */
  sharedDevice: boolean
  /** VAPID public key for the push card (#96). */
  vapidKey: string
}

/**
 * First access (#27): AC-05 confirm the details the Team Lead entered (Figma 167:252), then AC-06
 * choose alerts (167:318). Phone: full screen with the action bar; tablet and up: the sign-in
 * card frame. Rendered by /first-access with the person's data, and by /dev/first-access with
 * demo data for the harness.
 */
export async function FirstAccessView({
  step,
  fullName,
  initials,
  role,
  email,
  workIdLast4,
  sectors,
  lead,
  sharedDevice,
  vapidKey,
}: FirstAccessDetails) {
  const t = await getTranslations('firstAccess')
  return (
    <main className="flex min-h-dvh flex-col bg-bg-default pb-actionbar tablet:items-center tablet:justify-center tablet:bg-bg-subtle tablet:p-6">
      <div className="flex w-full flex-1 flex-col gap-5 px-4 py-6 tablet:max-w-120 tablet:flex-none tablet:rounded-lg tablet:border tablet:border-border-default tablet:bg-bg-default tablet:px-12 tablet:py-10">
        {step === 2 ? (
          <>
            <header className="flex flex-col gap-2">
              <p className="type-overline text-text-tertiary">{t('step', { step: 2 })}</p>
              <h1 className="type-m-title text-text-primary tablet:type-title-l">
                {t('alertsTitle')}
              </h1>
              <p className="type-m-body text-text-secondary tablet:type-body">{t('alertsLead')}</p>
            </header>
            <AlertsForm
              email={email}
              push={sharedDevice ? null : { vapidKey }}
              actionBar={<BackLink label={t('back')} />}
            />
          </>
        ) : (
          <>
            <header className="flex flex-col gap-2">
              <p className="type-overline text-text-tertiary">{t('step', { step: 1 })}</p>
              <div className="flex items-center gap-3">
                <Avatar initials={initials} />
                <h1 className="type-m-title text-text-primary tablet:type-title-l">
                  {t('welcome', { name: fullName })}
                </h1>
              </div>
              <p className="type-m-body text-text-secondary tablet:type-body">{t('detailsLead')}</p>
            </header>

            <dl className="rounded-md border border-border-default px-4 py-1">
              <DetailRow label={t('workId')} value={workIdLast4} mono />
              <DetailRow label={t('email')} value={email} />
              <DetailRow label={t('role')} value={t(`roles.${role}`)} />
              <DetailRow label={t('sectors')} value={sectors} />
              {lead ? <DetailRow label={t('teamLead')} value={lead} /> : null}
            </dl>
            <p className="type-body-sm text-text-secondary">
              {lead ? t('wrongData', { lead }) : t('wrongDataNoLead')}
            </p>

            <section aria-labelledby="first-access-can" className="flex flex-col gap-3">
              <h2 id="first-access-can" className="type-label text-text-primary">
                {t('canTitle')}
              </h2>
              <ul className="flex flex-col gap-3">
                {(['one', 'two', 'three'] as const).map((key, index) => {
                  const Icon = CAN_ICONS[index] ?? ListChecks
                  return (
                    <li key={key} className="flex items-center gap-2.5">
                      <Icon aria-hidden="true" className="size-4.5 shrink-0 text-icon-default" />
                      <span className="type-m-body text-text-primary tablet:type-body">
                        {t(`can.${role}.${key}`)}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </section>

            <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border-default bg-bg-default px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.25rem)] tablet:static tablet:flex tablet:justify-end tablet:border-0 tablet:bg-transparent tablet:p-0">
              <Button asChild size="lg" className="w-full tablet:w-auto">
                <Link href="/first-access?step=2">{t('continue')}</Link>
              </Button>
            </div>
          </>
        )}
      </div>
    </main>
  )
}
