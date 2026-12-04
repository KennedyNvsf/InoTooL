/**
 * Every screen the app ships, checked by `harness.spec.ts` at every viewport (Playwright
 * projects) and in every harness locale. A new screen is added here in the PR that builds
 * it (definition of done). Guide: docs/guides/testing.md.
 */
export type Screen = {
  /** Stable name used in test titles, e.g. "home" or "tl-01 machines". */
  name: string
  /** Path to open, with any query that selects the state (panel, filter, machine). */
  path: string
  /** Expected HTTP status of the document. Defaults to 200. */
  status?: number
  /**
   * Role the screen is opened as, once sign-in exists (M2). Screens without a role are public.
   * The harness signs in as this role before opening the path.
   */
  role?: 'tecnico' | 'team_lead' | 'consulta'
}

export const screens: readonly Screen[] = [
  { name: 'home', path: '/' },
  { name: 'not found', path: '/harness-missing-page', status: 404 },
  // Dev-only (E2E_MODE): every base component in its states (#5).
  { name: 'component gallery', path: '/dev/components' },
]
