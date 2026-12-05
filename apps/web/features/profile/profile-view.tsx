import { Monitor, Smartphone } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { Avatar } from '@/components/ui/avatar'
import { DetailRow } from '@/components/ui/detail-row'
import { Switch } from '@/components/ui/switch'

import {
  EmailAlertsRow,
  EndOtherSessionsButton,
  LanguageOptions,
  SignOutButton,
} from './profile-controls'

export type ProfileSession = {
  id: string
  current: boolean
  shared: boolean
  mobile: boolean
  browser: string
  os: string
  /** «agora» for this device, else the last use. */
  when: string
}

export type ProfileDetails = {
  fullName: string
  initials: string
  roleLabel: string
  workIdLast4: string
  email: string
  sectors: string
  lead: string | null
  emailEnabled: boolean
  locale: 'pt' | 'en'
  sessions: readonly ProfileSession[]
}

/**
 * Profile TC-13 (Figma 176:1390): details (read-only), alerts, language, signed-in sessions and
 * sign out. Rendered by /profile with the person's data, and by /dev/profile with demo data.
 */
export async function ProfileView({
  fullName,
  initials,
  roleLabel,
  workIdLast4,
  email,
  sectors,
  lead,
  emailEnabled,
  locale,
  sessions,
}: ProfileDetails) {
  const t = await getTranslations('profile')
  const others = sessions.filter((session) => !session.current).length

  return (
    <div className="flex max-w-160 flex-col gap-7">
      <header className="flex items-center gap-3">
        <Avatar initials={initials} />
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="type-m-heading text-text-primary tablet:type-title-l">{fullName}</h1>
          <p className="type-mono-sm text-text-secondary">
            {t('meta', { workId: workIdLast4, role: roleLabel })}
          </p>
        </div>
      </header>

      <Group title={t('yourDetails')} help={t('detailsHelp')}>
        <dl className="rounded-md border border-border-default px-4 py-1">
          <DetailRow label={t('email')} value={email} />
          <DetailRow label={t('sectors')} value={sectors} />
          {lead ? <DetailRow label={t('teamLead')} value={lead} /> : null}
        </dl>
      </Group>

      <Group title={t('alerts')} help={t('alertsHelp')}>
        <div className="rounded-md border border-border-default px-4 py-1">
          <EmailAlertsRow initial={emailEnabled} />
          <div className="flex items-center gap-3 py-3">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="type-m-label text-text-primary">{t('pushTitle')}</span>
              <span className="type-body-sm text-text-secondary">{t('pushBody')}</span>
            </div>
            <Switch
              label={t('pushTitle')}
              checked={false}
              disabled
              className="[&>span:first-child]:sr-only"
            />
          </div>
        </div>
      </Group>

      <Group title={t('language')}>
        <LanguageOptions locale={locale} />
      </Group>

      <Group title={t('sessions')}>
        <ul className="rounded-md border border-border-default px-4 py-1">
          {sessions.map((session) => {
            const Icon = session.mobile ? Smartphone : Monitor
            return (
              <li
                key={session.id}
                className="flex items-center gap-3 border-b border-border-default py-3 last:border-b-0"
              >
                <Icon aria-hidden="true" className="size-4.5 shrink-0 text-icon-default" />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="type-m-label text-text-primary">
                    {session.current
                      ? t('thisDevice')
                      : session.shared
                        ? t('sharedDevice')
                        : t('personalDevice')}
                  </span>
                  <span className="type-body-sm text-text-secondary">
                    {t('deviceMeta', {
                      browser: session.browser,
                      os: session.os,
                      when: session.when,
                    })}
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
        <EndOtherSessionsButton others={others} />
      </Group>

      <SignOutButton />
    </div>
  )
}

function Group({ title, help, children }: { title: string; help?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="type-overline text-text-tertiary">{title}</h2>
      {children}
      {help ? <p className="type-body-sm text-text-tertiary">{help}</p> : null}
    </section>
  )
}
