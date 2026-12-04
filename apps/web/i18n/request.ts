import { cookies } from 'next/headers'
import { getRequestConfig } from 'next-intl/server'

import { BUSINESS_TIME_ZONE } from '@inotool/domain'

import { getServerEnv } from '@/lib/env/server'

import { LOCALE_COOKIE, PSEUDO_LOCALE_COOKIE, resolveLocale } from './locale'
import { loadMessages } from './messages'
import { pseudoLocaliseMessages } from './pseudo'

export default getRequestConfig(async () => {
  const cookieStore = await cookies()
  const pseudo =
    getServerEnv().E2E_PSEUDO_LOCALE === '1' && cookieStore.get(PSEUDO_LOCALE_COOKIE)?.value === '1'
  const locale = pseudo ? 'en' : resolveLocale(cookieStore.get(LOCALE_COOKIE)?.value)
  const messages = await loadMessages(locale)

  return {
    locale,
    messages: pseudo ? pseudoLocaliseMessages(messages) : messages,
    timeZone: BUSINESS_TIME_ZONE,
  }
})
