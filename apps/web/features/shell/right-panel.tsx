'use client'

import { X } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { Route } from 'next'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useCallback, useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { IconButton } from '@/components/ui/button'
import { Sheet, SheetBody, SheetFooter, SheetHeader } from '@/components/ui/sheet'
import { duration, ease, reducedMotionTransition, seconds } from '@/lib/motion'

import {
  PAGE_PANEL_SLOT,
  panelTriggerKey,
  readPanel,
  withoutPanel,
  type PanelState,
} from './panel-url'
import { DESKTOP_QUERY, useMediaQuery } from './use-media-query'

/**
 * The element that last opened a panel. The same machine can have two triggers (its tree link
 * and its table row; the tree is hidden below 1280 px), so focus goes back to the one used.
 */
let lastTrigger: HTMLElement | null = null

if (typeof document !== 'undefined') {
  document.addEventListener(
    'click',
    (event) => {
      const target = event.target instanceof Element ? event.target : null
      const trigger = target?.closest<HTMLElement>('[data-panel-trigger]')
      if (trigger) lastTrigger = trigger
    },
    { capture: true },
  )
}

function isVisible(element: HTMLElement): boolean {
  return element.isConnected && element.getClientRects().length > 0
}

/** Returns focus to the row or link that opened the panel, or the first visible one for it. */
function focusTrigger(panel: PanelState) {
  window.requestAnimationFrame(() => {
    const key = panelTriggerKey(panel)
    const used =
      lastTrigger?.getAttribute('data-panel-trigger') === key && isVisible(lastTrigger)
        ? lastTrigger
        : null
    const fallback = [
      ...document.querySelectorAll<HTMLElement>(`[data-panel-trigger="${CSS.escape(key)}"]`),
    ].find(isVisible)
    ;(used ?? fallback)?.focus()
  })
}

/**
 * The right panel (Figma Right panel 36:952; Layout 15:103), driven by the URL so it survives
 * a reload and can be linked to (`panel-url.ts`).
 *
 * - 1440 px and up: beside the content, 400 px.
 * - 1280–1439 px: floating over the content, with the sheet shadow.
 * - Below 1280 px: a sheet over the scrim (tablet); on phones it covers the screen as a detail
 *   with a back button and the action bar.
 *
 * Esc or the close button removes the panel from the URL and returns focus to whatever opened
 * it. It slides in on ease/drawer (260 ms) and leaves faster (200 ms).
 */
export function RightPanel({
  content,
}: {
  /** What the open panel shows, rendered by the page (server data); null when closed. */
  content: { title: string; subtitle?: string; body: ReactNode; footer: ReactNode } | null
}) {
  const t = useTranslations('states')
  const params = useSearchParams()
  const pathname = usePathname()
  const router = useRouter()
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const panel = readPanel(params)

  const close = useCallback(() => {
    if (!panel) return
    router.replace(`${pathname}${withoutPanel(params)}` as Route, { scroll: false })
  }, [panel, params, pathname, router])

  // Return focus once the URL no longer has the panel, i.e. after the navigation has committed
  // and the page re-rendered; focusing earlier is undone by that re-render. Covers every way of
  // closing (Esc, ✕, scrim, swipe, back button, browser back).
  const panelKey = panel ? panelTriggerKey(panel) : null
  const lastPanel = useRef<PanelState | null>(null)
  useEffect(() => {
    if (lastPanel.current && !panel) focusTrigger(lastPanel.current)
    lastPanel.current = panel
    // `panel` is a new object on every render; its key is what changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panelKey])

  // The server doesn't know the screen size; the panel appears after hydration.
  if (isDesktop === null) return null

  const open = panel !== null && content !== null ? content : null

  if (!isDesktop) {
    return (
      <Sheet
        open={open !== null}
        onOpenChange={(next) => {
          if (!next) close()
        }}
        closeLabel={t('close')}
        onCloseAutoFocus={(event) => {
          // Focus goes back to the trigger once the URL has changed (effect above).
          event.preventDefault()
        }}
      >
        {open ? (
          <>
            <SheetHeader title={open.title} subtitle={open.subtitle} />
            <SheetBody>{open.body}</SheetBody>
            <SheetFooter>{open.footer}</SheetFooter>
          </>
        ) : null}
      </Sheet>
    )
  }

  // Beside the content, in the layout's panel slot (the page renders this component).
  const slot = document.getElementById(PAGE_PANEL_SLOT)
  if (!slot) return null
  return createPortal(
    <AnimatePresence>
      {open ? (
        <DockedPanel
          key="panel"
          title={open.title}
          subtitle={open.subtitle}
          closeLabel={t('close')}
          onClose={close}
          footer={open.footer}
        >
          {open.body}
        </DockedPanel>
      ) : null}
    </AnimatePresence>,
    slot,
  )
}

function DockedPanel({
  title,
  subtitle,
  closeLabel,
  onClose,
  footer,
  children,
}: {
  title: string
  subtitle?: string
  closeLabel: string
  onClose: () => void
  footer: ReactNode
  children: ReactNode
}) {
  const titleId = useId()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const reduceMotion = useReducedMotion()

  // Move focus into the panel when it opens, so keyboard and screen-reader users land on it.
  useEffect(() => {
    headingRef.current?.focus()
  }, [title])

  // Esc closes the panel, unless a menu, popover or dialog above it handles Esc first.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (document.querySelector('[data-radix-popper-content-wrapper], [role="dialog"]')) return
      onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [onClose])

  return (
    <motion.aside
      aria-labelledby={titleId}
      initial={reduceMotion ? { opacity: 0 } : { x: '100%' }}
      animate={
        reduceMotion
          ? { opacity: 1, transition: reducedMotionTransition }
          : { x: 0, transition: { duration: seconds(duration.panel), ease: ease.drawer } }
      }
      exit={
        reduceMotion
          ? { opacity: 0, transition: reducedMotionTransition }
          : { x: '100%', transition: { duration: seconds(duration.panelExit), ease: ease.drawer } }
      }
      className="fixed top-topbar right-0 bottom-0 z-30 flex w-panel flex-col border-l border-border-default bg-bg-default shadow-sheet wide:static wide:z-auto wide:shadow-none"
    >
      <div className="flex items-center gap-3 border-b border-border-default py-4 pr-3 pl-5">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2
            id={titleId}
            ref={headingRef}
            tabIndex={-1}
            className="truncate type-title-m text-text-primary outline-none"
          >
            {title}
          </h2>
          {subtitle ? (
            <p className="type-mono-sm break-words text-text-secondary">{subtitle}</p>
          ) : null}
        </div>
        <IconButton label={closeLabel} icon={<X />} onClick={onClose} size="md" />
      </div>
      <div className="relative flex-1 overflow-y-auto p-5">
        {/* Switching item (another machine, plan, field or guide) cross-fades the content
            (brief §13: «panel states cross-fade»). Keyed by the title; the first render doesn't
            fade, since the panel itself slides in. Reduced motion: the same fade, 150 ms. */}
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div
            key={title}
            initial={{ opacity: 0 }}
            animate={{
              opacity: 1,
              transition: reduceMotion
                ? reducedMotionTransition
                : { duration: seconds(duration.micro), ease: ease.out },
            }}
            exit={{ opacity: 0, transition: { duration: seconds(duration.popoverExit) } }}
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="flex items-center gap-2 border-t border-border-default px-5 py-4 [&>*:last-child]:flex-1">
        {footer}
      </div>
    </motion.aside>
  )
}

/**
 * A panel owned by a page (e.g. the person on Team, #29), with the right panel's layout and
 * motion: docked beside the content from 1440 px, floating at 1280–1439 px, a sheet below. The
 * page drives `open` from its URL and passes its own body and footer.
 */
export function PagePanel({
  open,
  title,
  subtitle,
  onClose,
  footer,
  children,
}: {
  open: boolean
  title: string
  subtitle?: string
  onClose: () => void
  footer: ReactNode
  children: ReactNode
}) {
  const t = useTranslations('states')
  const isDesktop = useMediaQuery(DESKTOP_QUERY)

  // The server doesn't know the screen size; the panel appears after hydration.
  if (isDesktop === null) return null

  if (!isDesktop) {
    return (
      <Sheet
        open={open}
        onOpenChange={(next) => {
          if (!next) onClose()
        }}
        closeLabel={t('close')}
      >
        {open ? (
          <>
            <SheetHeader title={title} subtitle={subtitle} />
            <SheetBody>{children}</SheetBody>
            <SheetFooter>{footer}</SheetFooter>
          </>
        ) : null}
      </Sheet>
    )
  }

  const slot = document.getElementById(PAGE_PANEL_SLOT)
  if (!slot) return null
  return createPortal(
    // A panel already open when the page loads (a link, a reload) is there at once; it slides
    // in only when opened from the page.
    <AnimatePresence initial={false}>
      {open ? (
        <DockedPanel
          key="page-panel"
          title={title}
          subtitle={subtitle}
          closeLabel={t('close')}
          onClose={onClose}
          footer={footer}
        >
          {children}
        </DockedPanel>
      ) : null}
    </AnimatePresence>,
    slot,
  )
}
