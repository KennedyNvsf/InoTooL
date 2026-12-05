'use client'

import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect } from 'react'

import { Popover } from '@/components/ui/menu'
import { LOCALE_COOKIE } from '@/i18n/locale'

import { DEVICE_COOKIE } from './cookies'

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365

function readCookie(name: string): string | null {
  const prefix = `${name}=`
  const entry = document.cookie.split('; ').find((part) => part.startsWith(prefix))
  return entry ? decodeURIComponent(entry.slice(prefix.length)) : null
}

/**
 * Keeps the device key in localStorage as well as its cookie (brief §8): if the cookie is
 * cleared, it is restored before signing in, so a known device isn't treated as new.
 */
export function DeviceKeySync() {
  useEffect(() => {
    const fromCookie = readCookie(DEVICE_COOKIE)
    if (fromCookie) {
      window.localStorage.setItem(DEVICE_COOKIE, fromCookie)
      return
    }
    const stored = window.localStorage.getItem(DEVICE_COOKIE)
    if (stored) {
      const secure = window.location.protocol === 'https:' ? '; secure' : ''
      document.cookie = `${DEVICE_COOKIE}=${encodeURIComponent(stored)}; path=/; max-age=${ONE_YEAR_SECONDS}; samesite=lax${secure}`
    }
  }, [])
  return null
}

const footerLink =
  'rounded-sm type-label-sm text-text-secondary underline-offset-4 hover:text-text-primary hover:underline'

/** Footer language switch: shows the current language and switches to the other (ADR-012). */
export function LanguageSwitch({ locale }: { locale: 'pt' | 'en' }) {
  const t = useTranslations('auth')
  const router = useRouter()

  return (
    <button
      type="button"
      aria-label={t('switchLanguage')}
      className={footerLink}
      onClick={() => {
        const next = locale === 'pt' ? 'en' : 'pt'
        document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=${ONE_YEAR_SECONDS}; samesite=lax`
        router.refresh()
      }}
    >
      {t('language')}
    </button>
  )
}

/** «Ajuda»: who to talk to when sign-in doesn't work. */
export function SignInHelp() {
  const t = useTranslations('auth')

  return (
    <Popover
      label={t('helpTitle')}
      align="center"
      trigger={
        <button type="button" className={footerLink}>
          {t('help')}
        </button>
      }
    >
      <p className="type-label text-text-primary">{t('helpTitle')}</p>
      <p className="mt-1 type-body text-text-secondary">{t('helpBody')}</p>
    </Popover>
  )
}
