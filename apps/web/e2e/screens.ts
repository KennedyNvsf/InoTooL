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
   * Role the screen is opened as. Screens without a role are public. The harness reuses the
   * session the setup project saved for this role (e2e/auth.setup.ts); without local Supabase
   * these screens skip.
   */
  role?: 'tecnico' | 'team_lead' | 'consulta'
}

export const screens: readonly Screen[] = [
  // Public: sign-in (#23) and privacy.
  { name: 'sign-in', path: '/sign-in' },
  { name: 'sign-in · session ended', path: '/sign-in?reason=timeout' },
  { name: 'privacy', path: '/privacy' },
  // «Não fui eu» (#25): the confirmation (any well-formed token shows it) and the invalid link.
  {
    name: 'não fui eu · confirm',
    path: '/nao-fui-eu?token=0f8fad5b-d9cb-469f-a165-70867728950e.harness',
  },
  { name: 'não fui eu · invalid link', path: '/nao-fui-eu' },
  // App shell (#7), behind sign-in from #23; static demo data until M3.
  { name: 'overview', path: '/', role: 'team_lead' },
  { name: 'my tasks', path: '/my-tasks', role: 'team_lead' },
  { name: 'sectors', path: '/sectors?area=lam-f1', role: 'team_lead' },
  {
    name: 'sectors · machine panel',
    path: '/sectors?area=lam-f1&panel=machine&machine=lam-f1-lam3',
    role: 'team_lead',
  },
  { name: 'tasks', path: '/tasks', role: 'team_lead' },
  { name: 'guides', path: '/guides', role: 'team_lead' },
  { name: 'team', path: '/team', role: 'team_lead' },
  { name: 'profile', path: '/profile', role: 'team_lead' },
  { name: 'not found', path: '/harness-missing-page', status: 404 },
  // PWA (#9): what a page request shows offline.
  { name: 'offline', path: '/offline' },
  // Dev-only (E2E_MODE): every base component in its states (#5).
  { name: 'component gallery', path: '/dev/components' },
  // Dev-only: first access AC-05 and AC-06 with demo data (#27).
  { name: 'first access · details', path: '/dev/first-access' },
  { name: 'first access · alerts', path: '/dev/first-access?step=2' },
  // Dev-only: profile TC-13 with demo data (#28); the real page is «profile» above.
  { name: 'profile · preview', path: '/dev/profile' },
  // Dev-only: Team TL-03 with demo people, a person open, and the add form (#29).
  { name: 'team · preview', path: '/dev/team' },
  { name: 'team · person', path: '/dev/team?person=p3' },
  { name: 'team · add person', path: '/dev/team?person=new' },
  // Dev-only: the opening screen AC-07/09 and its slow state AC-08 (#40).
  { name: 'opening', path: '/dev/loading' },
  { name: 'opening · slow', path: '/dev/loading?phase=slow' },
]
