'use client'

import { Bell, ChevronDown, LogOut, Search, UserRound } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'

import { EmptyState } from '@/components/states/empty-state'
import { signOutAction } from '@/features/auth/actions'
import { SharedSessionStatus } from '@/features/auth/shared-session-status'
import { useSharedSession } from '@/features/auth/shared-session-timer'
import type { FloorNavSector } from '@/features/floor/types'
import { cn } from '@/lib/utils'
import { Avatar } from '@/components/ui/avatar'
import { IconButton } from '@/components/ui/button'
import { Menu, MenuItem, MenuLabel, MenuSeparator, Popover } from '@/components/ui/menu'

import { Logo } from './logo'
import { hasSectorContext } from './navigation'

/** The signed-in person as the shell shows them (name in the menu, initials on the avatar). */
export type ShellUser = { name: string; initials: string }

/**
 * Top bar, 48 px, tablet and up (Figma Top bar 61:985): logo · sector/area switcher · search
 * (⌘K) · notifications · user. It sits above the scrolling area, so content never passes
 * under it and focus is never hidden by it. The switcher only shows where there is a sector
 * context. Search opens in M3; for now its trigger explains that.
 */
export function TopBar({ user, floor }: { user: ShellUser; floor: readonly FloorNavSector[] }) {
  const t = useTranslations('shell')
  const pathname = usePathname()
  const params = useSearchParams()
  const showSwitcher = hasSectorContext(pathname)
  const sector = floor.find((candidate) => candidate.id === params.get('sector'))
  const area = sector?.areas.find((candidate) => candidate.id === params.get('area'))
  // Shared device: the countdown and «Sair» take room, so search is the short 240 px version.
  const shared = useSharedSession() !== null

  return (
    <header className="hidden h-topbar shrink-0 items-center gap-3 border-b border-border-default bg-bg-default px-4 tablet:flex">
      <Link href="/" aria-label={t('home')} className="rounded-sm">
        <Logo />
      </Link>
      {showSwitcher ? (
        <>
          <span aria-hidden="true" className="h-5 w-px bg-border-default" />
          <Menu
            align="start"
            trigger={
              <button
                type="button"
                className="flex items-center gap-1.5 rounded-sm px-2 py-1.5 type-label-sm text-text-primary transition-colors duration-(--duration-hover) ease-standard hover:bg-bg-muted"
              >
                {/* Spoken name keeps the visible words in it, for speech-input users. */}
                <span className="sr-only">{t('switchArea')}</span>
                <span>{sector?.name ?? t('allSectors')}</span>
                {area ? (
                  <>
                    <span aria-hidden="true" className="text-text-tertiary">
                      /
                    </span>
                    <span>{area.name}</span>
                  </>
                ) : null}
                <ChevronDown aria-hidden="true" className="size-4 text-icon-default" />
              </button>
            }
          >
            {floor.map((candidate, index) => (
              <div key={candidate.id}>
                {index > 0 ? <MenuSeparator /> : null}
                <MenuLabel>{candidate.name}</MenuLabel>
                {candidate.areas.map((option) => (
                  <MenuItem key={option.id} asChild>
                    <Link
                      href={
                        `/sectors?${new URLSearchParams({ sector: candidate.id, area: option.id }).toString()}` as Route
                      }
                    >
                      {option.name}
                    </Link>
                  </MenuItem>
                ))}
              </div>
            ))}
          </Menu>
        </>
      ) : null}
      <span className="flex-1" />
      <SharedSessionStatus />
      <Popover
        label={t('search')}
        align="end"
        trigger={
          <button
            type="button"
            className={cn(
              'flex h-control-sm min-w-60 items-center gap-2 rounded-sm border border-border-default bg-bg-subtle pr-1.5 pl-2.5 text-left transition-colors duration-(--duration-hover) ease-standard hover:border-border-hover',
              !shared && 'desktop:min-w-80',
            )}
          >
            <Search aria-hidden="true" className="size-4 shrink-0 text-icon-default" />
            {/* text/secondary, not Figma's text/tertiary: tertiary on bg/subtle is 4.4:1 (TD-014). */}
            <span className="flex-1 type-body-dense whitespace-nowrap text-text-secondary">
              {shared ? t('searchShort') : t('searchPlaceholder')}
            </span>
            <kbd className="rounded-xs border border-border-default bg-bg-default px-1.5 py-0.5 type-mono-sm text-text-secondary">
              ⌘K
            </kbd>
          </button>
        }
      >
        <p className="type-body text-text-secondary">{t('searchSoon')}</p>
      </Popover>
      <NotificationsButton />
      <UserMenu user={user} />
    </header>
  )
}

/** Notifications (dot = unread). The list arrives with notifications (M2). */
export function NotificationsButton({ touch = false }: { touch?: boolean }) {
  const t = useTranslations('shell')

  return (
    <Popover
      label={t('notifications')}
      align="end"
      trigger={
        <IconButton
          label={t('notifications')}
          icon={<Bell />}
          size={touch ? 'auto' : 'md'}
          className={touch ? 'size-11' : undefined}
        />
      }
    >
      <EmptyState
        title={t('noNotifications')}
        description={t('noNotificationsBody')}
        className="py-4"
      />
    </Popover>
  )
}

/** User menu: profile and sign out. */
export function UserMenu({ user, touch = false }: { user: ShellUser; touch?: boolean }) {
  const t = useTranslations('shell')

  return (
    <Menu
      trigger={
        <button
          type="button"
          className={
            touch
              ? 'flex size-11 items-center justify-center rounded-full'
              : 'flex items-center rounded-full'
          }
        >
          <Avatar initials={user.initials} />
          <span className="sr-only">{t('userMenu', { name: user.name })}</span>
        </button>
      }
    >
      <MenuLabel>{user.name}</MenuLabel>
      <MenuItem asChild>
        <Link href="/profile">
          <UserRound aria-hidden="true" />
          {t('profile')}
        </Link>
      </MenuItem>
      <MenuSeparator />
      <MenuItem
        icon={<LogOut />}
        onSelect={() => {
          void signOutAction()
        }}
      >
        {t('signOut')}
      </MenuItem>
    </Menu>
  )
}
