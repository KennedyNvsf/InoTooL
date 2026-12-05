import { cn } from '@/lib/utils'

/**
 * Key/value line (Figma Detail row 35:651): mono values for IDs, dates, hours and counters;
 * text for words. Use inside a `<dl>`; the last row has no divider.
 */
export function DetailRow({
  label,
  value,
  mono = false,
}: {
  label: string
  value: string
  mono?: boolean
}) {
  return (
    <div className="flex items-start gap-3 border-b border-border-default py-2 last:border-b-0">
      <dt className="w-28 shrink-0 type-body-dense text-text-secondary">{label}</dt>
      <dd
        className={cn(
          'min-w-0 flex-1 break-words text-text-primary',
          mono ? 'type-mono' : 'type-body-dense',
        )}
      >
        {value}
      </dd>
    </div>
  )
}
