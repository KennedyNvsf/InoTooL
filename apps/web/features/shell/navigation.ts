import {
  BookOpen,
  ClipboardCheck,
  Factory,
  IdCard,
  LayoutDashboard,
  ListChecks,
  Settings,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { Route } from 'next'

/**
 * Main navigation (Figma Rail item 19:54, Bottom tab item 19:120). The rail (tablet and up)
 * shows the Team Lead's sections; the phone tab bar shows the técnico's four. Which items a
 * person sees will follow their role once sign-in exists (M2).
 */
export type NavItem = {
  key: 'overview' | 'myTasks' | 'sectors' | 'tasks' | 'guides' | 'team' | 'profile' | 'settings'
  href: Route
  icon: LucideIcon
  /** Shorter label for the phone tab bar, where the rail's name doesn't fit («Tarefas»). */
  tab?: 'myTasksShort'
}

export const RAIL_ITEMS: readonly NavItem[] = [
  { key: 'overview', href: '/', icon: LayoutDashboard },
  { key: 'myTasks', href: '/my-tasks', icon: ClipboardCheck },
  { key: 'sectors', href: '/sectors', icon: Factory },
  { key: 'tasks', href: '/tasks', icon: ListChecks },
  { key: 'guides', href: '/guides', icon: BookOpen },
  { key: 'team', href: '/team', icon: Users },
]

/** At the bottom of the rail, after the spacer (Figma T-01 Rail 88:1722): Definições. */
export const RAIL_FOOTER_ITEMS: readonly NavItem[] = [
  { key: 'settings', href: '/settings', icon: Settings },
]

export const TAB_ITEMS: readonly NavItem[] = [
  { key: 'myTasks', href: '/my-tasks', icon: ClipboardCheck, tab: 'myTasksShort' },
  { key: 'sectors', href: '/sectors', icon: Factory },
  { key: 'guides', href: '/guides', icon: BookOpen },
  { key: 'profile', href: '/profile', icon: IdCard },
]

/** A nav item is current on its own path and below it ("/" only matches itself). */
export function isCurrent(item: NavItem, pathname: string): boolean {
  if (item.href === '/') return pathname === '/'
  return pathname === item.href || pathname.startsWith(`${item.href}/`)
}

/** Pages that have a sector context show the sector switcher in the top bar (Figma 61:985). */
export function hasSectorContext(pathname: string): boolean {
  return pathname === '/sectors' || pathname.startsWith('/sectors/')
}

/**
 * Paths behind sign-in (the app's own sections). Anything else (sign-in, privacy, offline, dev
 * routes, unknown URLs that should 404) stays public. Checked by proxy.ts.
 */
export const SIGNED_IN_PATHS = [
  ...new Set([...RAIL_ITEMS, ...RAIL_FOOTER_ITEMS, ...TAB_ITEMS].map((item) => item.href)),
]

export function requiresSignIn(pathname: string): boolean {
  return SIGNED_IN_PATHS.some((href) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`),
  )
}
