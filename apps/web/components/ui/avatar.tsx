import { cn } from '@/lib/utils'

type AvatarProps = {
  initials: string
  /** Medium 32 px (top bar, menus); Small 24 px (table rows). Figma Avatar 18:189. */
  size?: 'md' | 'sm'
  className?: string
}

/**
 * Worker initials. Real photos only if INOVAFIL provides them with consent; never generated
 * faces. Always paired with the name nearby or as an accessible name on its button.
 */
export function Avatar({ initials, size = 'md', className }: AvatarProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full border border-border-selected bg-bg-selected text-text-brand',
        size === 'md' ? 'size-8 type-label-sm' : 'size-6 type-label-xs',
        className,
      )}
    >
      {initials}
    </span>
  )
}
