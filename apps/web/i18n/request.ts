import { cookies } from 'next/headers'
import { getRequestConfig } from 'next-intl/server'

import { BUSINESS_TIME_ZONE } from '@inotool/domain'

import { LOCALE_COOKIE, resolveLocale } from './locale'
import { loadMessages } from './messages'

export default getRequestConfig(async () => {
  const cookieStore = await cookies()
  const locale = resolveLocale(cookieStore.get(LOCALE_COOKIE)?.value)

  return {
    locale,
    messages: await loadMessages(locale),
    timeZone: BUSINESS_TIME_ZONE,
  }
})
