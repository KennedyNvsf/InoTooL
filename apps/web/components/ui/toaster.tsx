'use client'

import { Check, TriangleAlert, X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { CSSProperties } from 'react'
import { Toaster as SonnerToaster, toast as sonnerToast } from 'sonner'

/** Toasts stay 6 s (Figma 40:896); Sonner pauses the timer on hover and while the tab is hidden. */
const TOAST_DURATION_MS = 6000
/** Older toasts stack 8 px behind the newest (Figma 40:896). */
const TOAST_GAP_PX = 8

/**
 * The single toast region, bottom-centre (Figma 40:896). Toasts rise from the bottom, stack,
 * fan out on hover, and are dismissed by swipe or the close button. Sonner announces them in a
 * polite live region (role="status"). Mounted once, in the root layout.
 */
export function Toaster() {
  const t = useTranslations('states')

  return (
    <SonnerToaster
      position="bottom-center"
      duration={TOAST_DURATION_MS}
      gap={TOAST_GAP_PX}
      closeButton
      // Figma's toast holds a sentence and an action on one line (40:896, about 550 px wide);
      // Sonner's default is 356 px. Phones use the full width minus Sonner's margins.
      style={{ '--width': '560px' } as CSSProperties}
      containerAriaLabel={t('notifications')}
      icons={{
        success: <Check aria-hidden="true" className="size-4 text-status-ok-on-inverse" />,
        error: (
          <TriangleAlert aria-hidden="true" className="size-4 text-status-danger-on-inverse" />
        ),
        close: <X aria-hidden="true" className="size-4" />,
      }}
      toastOptions={{
        unstyled: true,
        closeButtonAriaLabel: t('close'),
        classNames: {
          toast:
            'flex w-full items-center gap-3 rounded-md bg-bg-inverse py-2 pr-2 pl-4 text-text-inverse shadow-toast',
          icon: 'flex shrink-0',
          content: 'min-w-0 flex-1',
          title: 'type-label-sm text-text-inverse',
          description: 'type-body-sm text-text-inverse opacity-80',
          actionButton:
            'shrink-0 rounded-sm border border-inverse-control px-2.5 py-1.5 type-label-sm text-text-inverse min-h-control-lg desktop:min-h-0',
          // Sonner positions its close button absolutely; ours sits in the row, as drawn.
          closeButton:
            'static! order-last flex size-control-lg shrink-0 transform-none! items-center justify-center rounded-sm border-0! bg-transparent! text-text-inverse desktop:size-control-sm',
        },
      }}
    />
  )
}

type ToastAction = { label: string; onClick: () => void }

/**
 * Show a toast. Success after saving a log («Manutenção registada · F2 · Cont4 está em dia»);
 * error keeps the form data and offers a retry («Tentar de novo»).
 */
export const toast = {
  success(message: string, action?: ToastAction) {
    return sonnerToast.success(message, { action })
  },
  error(message: string, action?: ToastAction) {
    return sonnerToast.error(message, { action })
  },
}
