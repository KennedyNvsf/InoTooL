'use client'

import { TriangleAlert } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { useRef, type ReactNode } from 'react'

import { cn } from '@/lib/utils'

import { Button } from './button'

type ConfirmDialogProps = {
  /** Element that opens the dialog, e.g. a destructive Button. Omit when controlled. */
  trigger?: ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Destructive: removes or voids something. Neutral: leaving with unsaved changes. */
  tone: 'destructive' | 'neutral'
  /** The question, with the object's name: «Remover o campo «Lubrificante»?» */
  title: string
  /** What happens to existing data. */
  message: string
  /** Optional count affected: «Afeta 8 máquinas do modelo Contínuo · Rieter.» */
  impact?: string
  /** Repeats the action verb: «Remover campo», «Sair sem guardar». */
  confirmLabel: string
  cancelLabel: string
  onConfirm: () => void
  /** Confirm is busy (e.g. waiting for the server); the dialog stays open. */
  confirming?: boolean
}

/**
 * Confirmation dialog (Figma Dialog 175:1491). Focus starts on Cancelar, stays inside while
 * open and returns to the trigger on close; Esc and the scrim close it (Radix Dialog). Opens
 * with a fade and scale 0.97 → 1 from the centre and closes faster; reduced motion = fade.
 */
export function ConfirmDialog({
  trigger,
  open,
  onOpenChange,
  tone,
  title,
  message,
  impact,
  confirmLabel,
  cancelLabel,
  onConfirm,
  confirming = false,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null)

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      {trigger ? <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger> : null}
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 animate-scrim bg-overlay-scrim" />
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-4">
          <DialogPrimitive.Content
            onOpenAutoFocus={(event) => {
              event.preventDefault()
              cancelRef.current?.focus()
            }}
            className="pointer-events-auto flex w-full max-w-110 animate-dialog flex-col gap-5 rounded-lg bg-bg-default p-6 shadow-overlay"
          >
            <div className="flex items-start gap-4">
              <span
                aria-hidden="true"
                className={cn(
                  'flex size-10 shrink-0 items-center justify-center rounded-full [&_svg]:size-5',
                  tone === 'destructive'
                    ? 'bg-status-danger-bg text-status-danger-fg'
                    : 'bg-bg-subtle text-icon-default',
                )}
              >
                <TriangleAlert />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <DialogPrimitive.Title className="type-heading text-text-primary">
                  {title}
                </DialogPrimitive.Title>
                <DialogPrimitive.Description className="type-body text-text-secondary">
                  {message}
                </DialogPrimitive.Description>
                {impact ? (
                  <p className="rounded-sm bg-bg-subtle p-3 type-body-sm text-text-primary">
                    {impact}
                  </p>
                ) : null}
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <DialogPrimitive.Close asChild>
                <Button ref={cancelRef} variant="secondary">
                  {cancelLabel}
                </Button>
              </DialogPrimitive.Close>
              <Button
                variant={tone === 'destructive' ? 'destructive' : 'primary'}
                loading={confirming}
                onClick={onConfirm}
              >
                {confirmLabel}
              </Button>
            </div>
          </DialogPrimitive.Content>
        </div>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
