import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

/** tailwind-merge that knows our `type-*` text styles conflict with each other. */
const twMerge = extendTailwindMerge<'type-style'>({
  extend: {
    classGroups: {
      'type-style': [{ type: [(value: string) => value.length > 0] }],
    },
  },
})

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
