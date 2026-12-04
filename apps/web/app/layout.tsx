import type { Metadata, Viewport } from 'next'
import { Geist_Mono, Inter, Lato } from 'next/font/google'
import { NextIntlClientProvider } from 'next-intl'
import { getLocale, getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { SerwistProvider } from '@serwist/turbopack/react'

import { Toaster } from '@/components/ui/toaster'
import { TooltipProvider } from '@/components/ui/tooltip'
import { OfflineCacheSync } from '@/features/pwa/offline-cache-sync'
import { HTML_LANG } from '@/i18n/locale'

import './globals.css'

// next/font downloads the files at build time and serves them from our own origin.
const inter = Inter({
  subsets: ['latin', 'latin-ext'],
  variable: '--font-inter',
  display: 'swap',
})

const geistMono = Geist_Mono({
  subsets: ['latin', 'latin-ext'],
  weight: ['400', '500'],
  variable: '--font-geist-mono',
  display: 'swap',
})

// Draft logo wordmark only (Figma Logo / InoTooL 23:107): Lato Bold until the mark is approved.
const lato = Lato({
  subsets: ['latin'],
  weight: '700',
  variable: '--font-lato',
  display: 'swap',
})

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('app')
  return {
    title: { default: t('name'), template: `%s · ${t('name')}` },
    description: t('description'),
    robots: { index: false, follow: false },
    icons: { apple: '/icons/180' },
    appleWebApp: { capable: true, title: t('name'), statusBarStyle: 'default' },
  }
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#ffffff',
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale()

  return (
    <html
      lang={HTML_LANG[locale]}
      className={`${inter.variable} ${geistMono.variable} ${lato.variable}`}
    >
      <body>
        {/* Service worker (ADR-008): off in `next dev`, where a cached shell would hide edits. */}
        <SerwistProvider
          swUrl="/serwist/sw.js"
          options={{ scope: '/' }}
          disable={process.env.NODE_ENV === 'development'}
        >
          <NextIntlClientProvider>
            <TooltipProvider>{children}</TooltipProvider>
            <Toaster />
          </NextIntlClientProvider>
          <OfflineCacheSync locale={locale} />
        </SerwistProvider>
      </body>
    </html>
  )
}
