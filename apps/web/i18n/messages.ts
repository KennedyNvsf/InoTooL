import type { Locale } from '@inotool/validation'

import type pt from '../messages/pt.json'

export type Messages = typeof pt

const loaders: Record<Locale, () => Promise<{ default: Messages }>> = {
  pt: () => import('../messages/pt.json'),
  en: () => import('../messages/en.json'),
}

export async function loadMessages(locale: Locale): Promise<Messages> {
  return (await loaders[locale]()).default
}
