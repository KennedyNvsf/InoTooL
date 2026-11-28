import type { Locale } from '@inotool/validation'

import type { Messages } from './i18n/messages'

declare module 'next-intl' {
  interface AppConfig {
    Locale: Locale
    Messages: Messages
  }
}
