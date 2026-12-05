'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'

import { cn } from '@/lib/utils'

import { Logo } from './logo'
import { isCurrent, TAB_ITEMS } from './navigation'
import { NotificationsButton, UserMenu, type ShellUser } from './top-bar'

/**
 * Phone app bar, 56 px below the status bar (Figma App bar 60:937, Home): logo, notifications
 * and user, each a 44 px target. Detail screens use the panel's back header instead.
 */
export function PhoneAppBar({ user }: { user: ShellUser }) {
  const t = useTranslations('shell')

  return (
    <header className="flex shrink-0 flex-col border-b border-border-default bg-bg-default pt-[env(safe-area-inset-top)] tablet:hidden">
      <div className="flex h-appbar items-center gap-1 pr-2 pl-4">
        <Link href="/my-tasks" aria-label={t('home')} className="rounded-sm">
          <Logo />
        </Link>
        <span className="flex-1" />
        <NotificationsButton touch />
        <UserMenu user={user} touch />
      </div>
    </header>
  )
}

/**
 * Phone tab bar (Figma Bottom tab bar 60:938): As minhas tarefas · Setores · Guias · Perfil.
 * Each tab is 56 px tall with a full-width target; the home-indicator area is the device's
 * bottom safe area. Hidden on tablet and up, where the rail takes over.
 */
export function BottomTabBar() {
  const t = useTranslations('shell.nav')
  const pathname = usePathname()

  return (
    <nav
      aria-label={t('label')}
      className="shrink-0 border-t border-border-default bg-bg-default pb-[env(safe-area-inset-bottom)] tablet:hidden"
    >
      <ul className="flex">
        {TAB_ITEMS.map((item) => {
          const current = isCurrent(item, pathname)
          const Icon = item.icon
          return (
            <li key={item.key} className="flex-1">
              <Link
                href={item.href}
                aria-current={current ? 'page' : undefined}
                className={cn(
                  'flex h-14 flex-col items-center justify-center gap-1 type-label-xs',
                  current ? 'text-text-brand' : 'text-text-secondary',
                )}
              >
                <Icon aria-hidden="true" className="size-6" />
                {t(item.tab ?? item.key)}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
