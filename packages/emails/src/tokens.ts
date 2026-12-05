/**
 * Values from Figma (Foundations, and the email layout N-01 `71:15`). Email clients don't support
 * CSS variables, so the hex values are written out here; they must match the app's tokens in
 * `apps/web/app/globals.css`. Never add a value that isn't in Figma.
 */
export const color = {
  bgDefault: '#ffffff', // bg/default
  bgSubtle: '#f5f8f8', // bg/subtle
  borderDefault: '#e0e5e6', // border/default
  textPrimary: '#172022', // text/primary
  textSecondary: '#566062', // text/secondary
  textTertiary: '#6e787a', // text/tertiary
  textBrand: '#1b3f48', // text/brand (petrol 700)
  actionPrimary: '#1b3f48', // action/primary
  actionPrimaryText: '#ffffff', // action/primary-text
} as const

export const radius = { sm: '6px', md: '8px', lg: '12px' } as const

/** Inter and Geist Mono aren't installed in mail apps: each stack falls back to system fonts. */
export const font = {
  sans: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  mono: "'Geist Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  logo: "Lato, Inter, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif",
} as const

/** Figma text styles used by the email (size / line height / weight / letter spacing). */
export const text = {
  overline: {
    fontFamily: font.mono,
    fontSize: '11px',
    lineHeight: '16px',
    fontWeight: 500,
    letterSpacing: '0.66px',
    textTransform: 'uppercase',
  },
  title: {
    fontFamily: font.sans,
    fontSize: '24px',
    lineHeight: '32px',
    fontWeight: 600,
    letterSpacing: '-0.48px',
  },
  body: { fontFamily: font.sans, fontSize: '14px', lineHeight: '20px', fontWeight: 400 },
  dense: { fontFamily: font.sans, fontSize: '13px', lineHeight: '18px', fontWeight: 400 },
  monoDense: { fontFamily: font.mono, fontSize: '13px', lineHeight: '18px', fontWeight: 400 },
  label: { fontFamily: font.sans, fontSize: '16px', lineHeight: '24px', fontWeight: 500 },
  small: {
    fontFamily: font.sans,
    fontSize: '12px',
    lineHeight: '16px',
    fontWeight: 400,
    letterSpacing: '0.06px',
  },
  monoSmall: { fontFamily: font.mono, fontSize: '12px', lineHeight: '16px', fontWeight: 400 },
  logo: { fontFamily: font.logo, fontSize: '16px', lineHeight: '24px', fontWeight: 700 },
} as const
