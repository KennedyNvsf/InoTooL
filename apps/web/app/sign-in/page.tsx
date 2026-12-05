import { Clock } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'

import { Banner } from '@/components/states/banner'
import { DeviceKeySync, LanguageSwitch, SignInHelp } from '@/features/auth/sign-in-extras'
import { SignInForm } from '@/features/auth/sign-in-form'
import { safeNextPath } from '@/features/auth/sign-in-input'
import { Logo } from '@/features/shell/logo'
import { getCurrentPerson } from '@/lib/auth/current-person'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth')
  return { title: t('pageTitle') }
}

type SignInPageProps = { searchParams: Promise<{ next?: string; reason?: string }> }

const footerLink =
  'rounded-sm type-label-sm text-text-secondary underline-offset-4 hover:text-text-primary hover:underline'

/**
 * Sign-in (Figma AC-01 28:4, AC-02 166:70, AC-03 166:190, AC-04 167:172). Desktop: the split
 * card with the floor-photo placeholder; tablet: the form card alone; phone: full screen with
 * «Entrar» in the action bar. There is no "create account": the Team Lead adds people.
 */
export default async function SignInPage({ searchParams }: SignInPageProps) {
  const params = await searchParams
  if (await getCurrentPerson()) redirect(safeNextPath(params.next))

  const t = await getTranslations('auth')
  const locale = (await getLocale()) === 'en' ? 'en' : 'pt'
  const next = params.next && safeNextPath(params.next) === params.next ? params.next : undefined

  return (
    <main className="flex min-h-dvh flex-col bg-bg-default pb-actionbar tablet:items-center tablet:justify-center tablet:gap-6 tablet:bg-bg-subtle tablet:p-6">
      <DeviceKeySync />
      {params.reason === 'timeout' ? (
        <Banner
          tone="info"
          icon={<Clock />}
          title={t('sessionEndedTitle')}
          description={t('sessionEndedBody')}
          className="m-4 mb-0 tablet:m-0 tablet:w-full tablet:max-w-120 desktop:max-w-260"
        />
      ) : null}

      <div className="flex w-full flex-1 overflow-hidden bg-bg-default tablet:max-w-120 tablet:flex-none tablet:rounded-lg tablet:border tablet:border-border-default desktop:h-160 desktop:max-w-260">
        <div className="flex w-full flex-col gap-6 px-4 py-6 tablet:justify-between tablet:px-12 tablet:py-10 desktop:w-120 desktop:shrink-0">
          <Logo />
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <h1 className="text-text-primary">
                <span className="type-m-title tablet:hidden">{t('phoneTitle')}</span>
                <span className="hidden type-title-l tablet:inline">{t('title')}</span>
              </h1>
              <p className="text-text-secondary">
                <span className="type-m-body tablet:hidden">{t('phoneLead')}</span>
                <span className="hidden type-body tablet:inline">{t('lead')}</span>
              </p>
            </div>
            <SignInForm next={next} locale={locale} />
            <p className="type-body-sm text-text-secondary">{t('noAccess')}</p>
          </div>
          <p className="hidden type-mono-sm text-text-tertiary tablet:block">{t('copyright')}</p>
        </div>

        {/* Floor photo: pending from INOVAFIL (design request; image register when it lands). */}
        <div className="hidden flex-1 flex-col justify-between bg-bg-inverse p-10 text-text-inverse desktop:flex">
          <p className="type-overline">{t('photoPending')}</p>
          <div className="flex flex-col gap-2">
            <p className="type-mono-sm">{t('photoPlace')}</p>
            <p className="type-title-m">{t('photoTitle')}</p>
            <p className="type-body-dense opacity-80">{t('photoBody')}</p>
          </div>
        </div>
      </div>

      <nav
        aria-label={t('help')}
        className="flex items-center justify-center gap-4 px-4 pb-6 tablet:pb-0"
      >
        <LanguageSwitch locale={locale} />
        <span aria-hidden="true" className="type-label-sm text-text-tertiary">
          ·
        </span>
        <Link href="/privacy" className={footerLink}>
          {t('privacy')}
        </Link>
        <span aria-hidden="true" className="type-label-sm text-text-tertiary">
          ·
        </span>
        <SignInHelp />
      </nav>
    </main>
  )
}
