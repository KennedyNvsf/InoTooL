import { Calendar, CircleDot, Hash, SquareCheck, Type, type LucideIcon } from 'lucide-react'

import type { FieldType, TemplateField } from '@inotool/validation'

/** The type glyph in a field row (Figma TL-05 88:1634): check, #, T, choice, date. */
export const FIELD_ICON: Record<FieldType, LucideIcon> = {
  check: SquareCheck,
  number: Hash,
  text: Type,
  choice: CircleDot,
  date: Calendar,
}

export function FieldIcon({ type }: { type: TemplateField['type'] }) {
  const Icon = FIELD_ICON[type]
  return (
    <span
      aria-hidden="true"
      className="flex size-8 shrink-0 items-center justify-center rounded-sm border border-border-default bg-bg-default text-icon-default [&_svg]:size-4"
    >
      <Icon />
    </span>
  )
}
