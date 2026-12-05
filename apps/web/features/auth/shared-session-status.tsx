'use client'

import { Clock, LogOut } from 'lucide-react'
import { useTranslations } from 'next-intl'

import { Button } from '@/components/ui/button'

import { signOutAction } from './actions'
import { countdownVisible, minutesLeft } from './shared-session'
import { useSharedSession } from './shared-session-timer'

/**
 * Shared-device part of the top bar (Figma Top bar · Device=Shared 61:946): «Partilhado», the
 * countdown in the last 5 minutes and a one-tap «Sair». Nothing on a personal device. Screen
 * readers hear the countdown when it appears and at the last minute, not every minute.
 */
export function SharedSessionStatus() {
  const t = useTranslations('shell')
  const session = useSharedSession()
  if (!session) return null

  const { idleMs, remaining } = session
  const visible = countdownVisible(remaining, idleMs)
  const minutes = minutesLeft(remaining)
  const firstMinutes = minutesLeft(idleMs / 3)
  const announce = visible && (minutes === firstMinutes || minutes === 1)

  return (
    <>
      <span className="flex items-center gap-1.5 rounded-full border border-border-default bg-bg-subtle py-1.5 pr-3 pl-2.5 type-body-sm whitespace-nowrap text-text-secondary">
        <Clock aria-hidden="true" className="size-3.5 text-icon-default" />
        {visible ? t('sharedEnding', { minutes }) : t('shared')}
      </span>
      <span role="status" className="sr-only">
        {announce ? t('sharedAnnounce', { minutes }) : ''}
      </span>
      <Button
        variant="ghost"
        icon={<LogOut />}
        onClick={() => {
          void signOutAction()
        }}
      >
        {t('signOut')}
      </Button>
    </>
  )
}
