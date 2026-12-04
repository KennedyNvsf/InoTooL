'use client'

import { X } from 'lucide-react'
import {
  AnimatePresence,
  motion,
  useDragControls,
  useReducedMotion,
  type PanInfo,
} from 'motion/react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { createContext, use, useRef, useState, type ReactNode } from 'react'

import { duration, ease, reducedMotionTransition, seconds } from '@/lib/motion'
import { cn } from '@/lib/utils'

import { IconButton } from './button'

/**
 * Drag-to-dismiss: a fling faster than 0.11 px/ms (Figma 74:2) closes the sheet, as does
 * dragging it past half its width.
 */
const DISMISS_VELOCITY_PX_PER_S = 110
const DISMISS_DISTANCE_RATIO = 0.5

const SheetContext = createContext<{ close: () => void; closeLabel: string } | null>(null)

type SheetProps = {
  trigger?: ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Accessible name of the close button, e.g. «Fechar». */
  closeLabel: string
  children: ReactNode
}

/**
 * Sheet: the right panel as an overlay (Figma Sheet 62:231, Right panel 36:952). Slides in from
 * the right over the 32 % scrim (panel 260 ms, ease/drawer) and leaves faster (200 ms). Drag it
 * right to dismiss. Focus is trapped while open and returns to the trigger; Esc and the scrim
 * close it (Radix Dialog). Reduced motion: a 150 ms fade, no slide; dragging still works.
 *
 * Placing the panel in the shell (beside content on wide screens) is the app shell ticket.
 */
export function Sheet({ trigger, open, onOpenChange, closeLabel, children }: SheetProps) {
  const [uncontrolled, setUncontrolled] = useState(false)
  const isOpen = open ?? uncontrolled
  const reduceMotion = useReducedMotion()
  const panelRef = useRef<HTMLDivElement>(null)
  // Only a finger drags the sheet; a mouse keeps selecting text inside it.
  const dragControls = useDragControls()

  const setOpen = (next: boolean) => {
    setUncontrolled(next)
    onOpenChange?.(next)
  }

  const slideIn = { duration: seconds(duration.panel), ease: ease.drawer }
  const slideOut = { duration: seconds(duration.panelExit), ease: ease.drawer }

  const onDragEnd = (info: PanInfo) => {
    const width = panelRef.current?.offsetWidth ?? 0
    if (
      info.velocity.x > DISMISS_VELOCITY_PX_PER_S ||
      info.offset.x > width * DISMISS_DISTANCE_RATIO
    ) {
      setOpen(false)
    }
  }

  return (
    <DialogPrimitive.Root open={isOpen} onOpenChange={setOpen}>
      {trigger ? <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger> : null}
      <AnimatePresence>
        {isOpen ? (
          <DialogPrimitive.Portal forceMount>
            <DialogPrimitive.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-40 bg-overlay-scrim"
                initial={{ opacity: 0 }}
                animate={{
                  opacity: 1,
                  transition: reduceMotion ? reducedMotionTransition : slideIn,
                }}
                exit={{ opacity: 0, transition: reduceMotion ? reducedMotionTransition : slideOut }}
              />
            </DialogPrimitive.Overlay>
            <DialogPrimitive.Content asChild forceMount aria-describedby={undefined}>
              <motion.div
                ref={panelRef}
                className="fixed inset-y-0 right-0 z-50 flex w-full max-w-panel touch-pan-y flex-col bg-bg-default shadow-sheet outline-none"
                initial={reduceMotion ? { opacity: 0 } : { x: '100%' }}
                animate={
                  reduceMotion
                    ? { opacity: 1, transition: reducedMotionTransition }
                    : { x: 0, transition: slideIn }
                }
                exit={
                  reduceMotion
                    ? { opacity: 0, transition: reducedMotionTransition }
                    : { x: '100%', transition: slideOut }
                }
                drag="x"
                dragListener={false}
                dragControls={dragControls}
                onPointerDown={(event) => {
                  if (event.pointerType === 'touch') dragControls.start(event)
                }}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={{ left: 0, right: 1 }}
                dragMomentum={false}
                onDragEnd={(_event, info) => {
                  onDragEnd(info)
                }}
              >
                <SheetContext
                  value={{
                    close: () => {
                      setOpen(false)
                    },
                    closeLabel,
                  }}
                >
                  {children}
                </SheetContext>
              </motion.div>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        ) : null}
      </AnimatePresence>
    </DialogPrimitive.Root>
  )
}

/** Panel header (Figma 23:154): title, optional mono subtitle (machine · plan) and close. */
export function SheetHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  const context = use(SheetContext)

  return (
    <div className="flex items-center gap-3 border-b border-border-default py-4 pr-3 pl-5">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <DialogPrimitive.Title className="truncate type-title-m text-text-primary">
          {title}
        </DialogPrimitive.Title>
        {subtitle ? <p className="truncate type-mono-sm text-text-secondary">{subtitle}</p> : null}
      </div>
      <DialogPrimitive.Close asChild>
        <IconButton label={context?.closeLabel ?? ''} icon={<X />} />
      </DialogPrimitive.Close>
    </div>
  )
}

/** Scrolling content between header and footer. */
export function SheetBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('flex-1 overflow-y-auto p-5', className)}>{children}</div>
}

/**
 * Footer pinned to the bottom (Figma Panel footer 35:675): one secondary and one primary that
 * fills the remaining width.
 */
export function SheetFooter({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 border-t border-border-default px-5 py-4 [&>*:last-child]:flex-1">
      {children}
    </div>
  )
}
