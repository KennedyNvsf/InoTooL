'use client'

import { motion, useReducedMotion } from 'motion/react'
import { Switch as SwitchPrimitive } from 'radix-ui'
import { useId, useState, type ComponentProps } from 'react'

import { spring } from '@/lib/motion'
import { cn } from '@/lib/utils'

type SwitchProps = Omit<ComponentProps<typeof SwitchPrimitive.Root>, 'children'> & {
  label: string
  /** A line under the label, e.g. what turning it off does (Figma TL-07 155:2785). */
  description?: string
  /** State read as text beside the switch, e.g. "Ativo" / "Inativo" (Figma 52:871). */
  stateText?: { on: string; off: string }
}

/** Knob travel: 36 px track − 16 px knob − 2 × 2 px inset (Figma 52:863). */
const KNOB_TRAVEL = 16

/**
 * On/off for sector access and notification channels (Figma Switch 52:871), always inside a
 * labelled row that is the target (≥ 44 px on touch). The knob moves on the interruptible
 * `spring.default`; the track colour cross-fades over 180 ms. With reduced motion the knob
 * jumps and only the colour changes. Track off uses control/off (4.5:1 against the page).
 */
export function Switch({
  label,
  description,
  stateText,
  checked,
  defaultChecked,
  onCheckedChange,
  disabled,
  className,
  id,
  ...props
}: SwitchProps) {
  const generatedId = useId()
  const switchId = id ?? generatedId
  const labelId = `${switchId}-label`
  const descriptionId = `${switchId}-description`
  const [uncontrolled, setUncontrolled] = useState(defaultChecked ?? false)
  const isOn = checked ?? uncontrolled
  const reduceMotion = useReducedMotion()

  return (
    <label
      htmlFor={switchId}
      className={cn(
        'flex min-h-control-lg cursor-pointer items-center justify-between gap-3 desktop:min-h-control-md',
        disabled && 'cursor-default',
        className,
      )}
    >
      <span className="flex min-w-0 flex-col gap-0.5">
        <span
          id={labelId}
          className={cn('type-body', disabled ? 'text-action-disabled-text' : 'text-text-primary')}
        >
          {label}
        </span>
        {description ? (
          <span id={descriptionId} className="type-body-sm text-text-secondary">
            {description}
          </span>
        ) : null}
      </span>
      <span className="flex items-center gap-2">
        {stateText ? (
          <span aria-hidden="true" className="type-body-sm text-text-secondary">
            {isOn ? stateText.on : stateText.off}
          </span>
        ) : null}
        <SwitchPrimitive.Root
          id={switchId}
          checked={isOn}
          disabled={disabled}
          // The description sits inside the row's <label>: name the switch by its label alone.
          aria-labelledby={description ? labelId : undefined}
          aria-describedby={description ? descriptionId : undefined}
          onCheckedChange={(next) => {
            setUncontrolled(next)
            onCheckedChange?.(next)
          }}
          className={cn(
            'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full bg-control-off p-0.5',
            'transition-colors duration-(--duration-micro) ease-standard',
            'disabled:bg-action-disabled data-[state=checked]:bg-action-primary disabled:data-[state=checked]:bg-action-disabled',
          )}
          {...props}
        >
          <SwitchPrimitive.Thumb asChild>
            <motion.span
              className="block size-4 rounded-full bg-bg-default shadow-knob"
              initial={false}
              animate={{ x: isOn ? KNOB_TRAVEL : 0 }}
              transition={reduceMotion ? { duration: 0 } : spring.default}
            />
          </SwitchPrimitive.Thumb>
        </SwitchPrimitive.Root>
      </span>
    </label>
  )
}
