'use client'

import { RadioGroup } from 'radix-ui'

import { cn } from '@/lib/utils'

export type RadioCardOption<T extends string> = {
  value: T
  label: string
  description: string
  /** Language of the option's text, when it differs from the page (e.g. «English»). */
  lang?: string
}

/**
 * Single choice with an explanation (Figma Radio option 52:884), e.g. a person's role or the
 * language. The whole card is the target; arrow keys move between options.
 */
export function RadioCards<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled = false,
}: {
  /** Accessible name of the group. */
  label: string
  value: T
  options: readonly RadioCardOption<T>[]
  onChange: (value: T) => void
  disabled?: boolean
}) {
  return (
    <RadioGroup.Root
      aria-label={label}
      value={value}
      disabled={disabled}
      className="flex flex-col gap-2"
      onValueChange={(next) => {
        const option = options.find((candidate) => candidate.value === next)
        if (option) onChange(option.value)
      }}
    >
      {options.map((option) => (
        <RadioGroup.Item
          key={option.value}
          value={option.value}
          lang={option.lang}
          className={cn(
            'flex items-start gap-3 rounded-md border bg-bg-default p-3 text-left transition-colors duration-(--duration-hover) ease-standard',
            'data-[state=checked]:border-[1.5px] data-[state=checked]:border-border-selected data-[state=checked]:bg-bg-selected',
            'data-[state=unchecked]:border-border-default hover:data-[state=unchecked]:border-border-hover',
          )}
        >
          <span
            aria-hidden="true"
            className="mt-px flex size-4.5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-border-strong in-data-[state=checked]:border-action-primary"
          >
            <RadioGroup.Indicator className="size-2 rounded-full bg-action-primary" />
          </span>
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="type-label text-text-primary">{option.label}</span>
            <span className="type-body-sm text-text-secondary">{option.description}</span>
          </span>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  )
}
