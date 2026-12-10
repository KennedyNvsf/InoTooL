'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'

import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

import { isCurrent, RAIL_FOOTER_ITEMS, RAIL_ITEMS, type NavItem } from './navigation'

/**
 * Icon rail, 56 px, tablet and up (Figma T-01 62:44, Rail item 19:54). Each item has its name
 * as a tooltip on hover and focus and as its accessible name. No animation on change; the page
 * content cross-fades (`app/(app)/template.tsx`).
 */
export function Rail() {
  const t = useTranslations('shell.nav')
  const pathname = usePathname()

  return (
    <nav
      aria-label={t('label')}
      className="hidden w-rail shrink-0 flex-col gap-2 border-r border-border-default bg-bg-subtle p-2 tablet:flex"
    >
      {RAIL_ITEMS.map((item) => (
        <RailLink key={item.key} item={item} pathname={pathname} label={t(item.key)} />
      ))}
      <div aria-hidden="true" className="flex-1" />
      {RAIL_FOOTER_ITEMS.map((item) => (
        <RailLink key={item.key} item={item} pathname={pathname} label={t(item.key)} />
      ))}
    </nav>
  )
}

function RailLink({ item, pathname, label }: { item: NavItem; pathname: string; label: string }) {
  const current = isCurrent(item, pathname)
  const Icon = item.icon
  return (
    <Tooltip content={label} side="right">
      <Link
        href={item.href}
        aria-label={label}
        aria-current={current ? 'page' : undefined}
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-md border border-transparent text-icon-default',
          current ? 'border-border-selected bg-bg-selected text-text-brand' : 'hover:bg-bg-muted',
        )}
      >
        <Icon aria-hidden="true" className="size-5" />
      </Link>
    </Tooltip>
  )
}
