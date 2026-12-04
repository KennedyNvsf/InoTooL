'use client'

import { LayoutGroup, motion, useReducedMotion } from 'motion/react'
import { Tabs as TabsPrimitive } from 'radix-ui'
import {
  createContext,
  use,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
} from 'react'

import { duration, ease, seconds } from '@/lib/motion'
import { cn } from '@/lib/utils'

type TabsContextValue = { value: string; animate: boolean }

const TabsContext = createContext<TabsContextValue | null>(null)

type TabsProps = ComponentProps<typeof TabsPrimitive.Root>

/**
 * Machine page tabs (Figma Tab 19:107): Resumo · Planos · Guias · Histórico · Notas. The active
 * tab has a 2 px petrol underline and primary text. The underline slides to the new tab
 * (micro 180 ms, ease/in-out), but not when switching with the keyboard or with reduced motion.
 */
export function Tabs({ value, defaultValue, onValueChange, className, ...props }: TabsProps) {
  const [uncontrolled, setUncontrolled] = useState(defaultValue ?? '')
  const current = value ?? uncontrolled
  const reduceMotion = useReducedMotion()
  const fromKeyboard = useRef(false)
  const [animate, setAnimate] = useState(true)
  // Keeps each Tabs' underline animating within its own group.
  const groupId = useId()

  return (
    <TabsContext value={{ value: current, animate: animate && !reduceMotion }}>
      <LayoutGroup id={groupId}>
        <TabsPrimitive.Root
          value={current}
          onValueChange={(next) => {
            setAnimate(!fromKeyboard.current)
            fromKeyboard.current = false
            setUncontrolled(next)
            onValueChange?.(next)
          }}
          onKeyDownCapture={(event: KeyboardEvent) => {
            fromKeyboard.current =
              event.key.startsWith('Arrow') || event.key === 'Home' || event.key === 'End'
          }}
          onPointerDownCapture={() => {
            fromKeyboard.current = false
          }}
          className={cn('flex flex-col', className)}
          {...props}
        />
      </LayoutGroup>
    </TabsContext>
  )
}

export function TabsList({ className, ...props }: ComponentProps<typeof TabsPrimitive.List>) {
  return <TabsPrimitive.List className={cn('flex', className)} {...props} />
}

export function TabsTrigger({
  className,
  value,
  children,
  ...props
}: ComponentProps<typeof TabsPrimitive.Trigger>) {
  const context = use(TabsContext)
  const isActive = context?.value === value

  return (
    <TabsPrimitive.Trigger
      value={value}
      className={cn(
        'relative flex h-10 min-w-20 items-center justify-center px-1 type-label-sm whitespace-nowrap text-text-secondary',
        'transition-colors duration-(--duration-hover) ease-standard hover:text-text-primary data-[state=active]:text-text-primary',
        className,
      )}
      {...props}
    >
      {children}
      {isActive ? (
        <motion.span
          aria-hidden="true"
          layoutId="tab-underline"
          className="absolute inset-x-0 bottom-0 h-0.5 bg-action-primary"
          transition={
            context.animate
              ? { duration: seconds(duration.micro), ease: ease.inOut }
              : { duration: 0 }
          }
        />
      ) : null}
    </TabsPrimitive.Trigger>
  )
}

export function TabsContent({ className, ...props }: ComponentProps<typeof TabsPrimitive.Content>) {
  // The panel is focusable (Radix), so it keeps the global focus ring.
  return <TabsPrimitive.Content className={className} {...props} />
}
