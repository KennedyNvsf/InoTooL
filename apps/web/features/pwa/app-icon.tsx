/**
 * App icon: the draft logo mark (Lucide "bolt", ISC licence; Figma Logo / InoTooL 23:107) in
 * white on brand petrol. Stands in until design request R1 draws the icons (TD-015,
 * docs/guides/images.md). Rendered to PNG by `next/og` at build time.
 */

/** petrol-700 (Figma Colour 12:2) and white: the action/primary pair. */
const BACKGROUND = '#1b3f48'
const FOREGROUND = '#ffffff'

/** Path data copied from lucide-react's "bolt" icon (24 × 24 viewBox). */
const BOLT_PATH =
  'M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z'

/**
 * `maskable` icons keep the mark inside the central 80 % safe zone, because launchers crop
 * them to circles or rounded squares.
 */
export function AppIcon({ size, maskable = false }: { size: number; maskable?: boolean }) {
  const mark = Math.round(size * (maskable ? 0.5 : 0.62))
  return (
    <div
      style={{
        width: size,
        height: size,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: BACKGROUND,
        borderRadius: maskable ? 0 : Math.round(size * 0.22),
      }}
    >
      <svg
        width={mark}
        height={mark}
        viewBox="0 0 24 24"
        fill="none"
        stroke={FOREGROUND}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={BOLT_PATH} />
        <circle cx="12" cy="12" r="4" />
      </svg>
    </div>
  )
}

export const APP_ICON_SIZES = ['192', '512', '512-maskable', '180'] as const
export type AppIconSize = (typeof APP_ICON_SIZES)[number]
