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
  { name: 'overview · all tasks', path: '/?tasks=all', role: 'team_lead' },
  { name: 'overview (consulta)', path: '/', role: 'consulta' },
  { name: 'overview · preview', path: '/dev/overview' },
  { name: 'overview · preview empty', path: '/dev/overview?empty=1' },
  { name: 'my tasks', path: '/my-tasks', role: 'team_lead' },
  // Setores TL-08 / TL-09 and the Team Lead's forms from the database (#59).
  { name: 'sectors · overview', path: '/sectors', role: 'team_lead' },
  { name: 'sectors · overview (técnico)', path: '/sectors', role: 'tecnico' },
  {
    name: 'sectors · sector',
    path: '/sectors?sector=00000000-0000-4000-8000-000000001002',
    role: 'team_lead',
  },
  { name: 'sectors · add sector', path: '/sectors?edit=new-sector', role: 'team_lead' },
  { name: 'sectors · add area', path: '/sectors?edit=new-area', role: 'team_lead' },
  {
    name: 'sectors · edit sector',
    path: '/sectors?sector=00000000-0000-4000-8000-000000001001&edit=sector:00000000-0000-4000-8000-000000001001',
    role: 'team_lead',
  },
  {
    name: 'sectors · edit area',
    path: '/sectors?edit=area:00000000-0000-4000-8000-000000002002',
    role: 'team_lead',
  },
  // An area's machines and a machine's panel from the database (#64), seed ids.
  {
    name: 'sectors · area',
    path: '/sectors?sector=00000000-0000-4000-8000-000000001001&area=00000000-0000-4000-8000-000000002001',
    role: 'team_lead',
  },
  {
    name: 'sectors · machine panel',
    path: '/sectors?sector=00000000-0000-4000-8000-000000001002&area=00000000-0000-4000-8000-000000002002&panel=machine&machine=00000000-0000-4000-8000-000000004006',
    role: 'team_lead',
  },
  {
    name: 'sectors · machine panel (técnico, other sector)',
    path: '/sectors?sector=00000000-0000-4000-8000-000000001002&area=00000000-0000-4000-8000-000000002002&panel=machine&machine=00000000-0000-4000-8000-000000004006',
    role: 'tecnico',
  },
  {
    name: 'sectors · machine panel (no plan)',
    path: '/sectors?sector=00000000-0000-4000-8000-000000001001&area=00000000-0000-4000-8000-000000002001&panel=machine&machine=00000000-0000-4000-8000-000000004003',
    role: 'team_lead',
  },
  // #80: «Editar máquina» in place of the machine panel.
  {
    name: 'sectors · edit machine',
    path: '/sectors?sector=00000000-0000-4000-8000-000000001002&area=00000000-0000-4000-8000-000000002002&panel=machine&machine=00000000-0000-4000-8000-000000004006&edit=machine:00000000-0000-4000-8000-000000004006',
    role: 'team_lead',
  },
  // Definições › Modelos de máquina TL-05 / TL-11 from the database (#60), restored in #61.
  { name: 'models', path: '/settings/models', role: 'team_lead' },
  { name: 'models (técnico)', path: '/settings/models', role: 'tecnico' },
  {
    name: 'models · field',
    path: '/settings/models?model=00000000-0000-4000-8000-000000003001&field=leitura-do-contador',
    role: 'team_lead',
  },
  {
    name: 'models · new field',
    path: '/settings/models?model=00000000-0000-4000-8000-000000003001&field=new',
    role: 'team_lead',
  },
  { name: 'models · add model', path: '/settings/models?edit=new-model', role: 'team_lead' },
  // Plans TL-06 / TL-12 (#61).
  {
    name: 'models · plans',
    path: '/settings/models?model=00000000-0000-4000-8000-000000003001&tab=plans',
    role: 'team_lead',
  },
  {
    name: 'models · plan',
    path: '/settings/models?model=00000000-0000-4000-8000-000000003001&plan=00000000-0000-4000-8000-000000005001',
    role: 'team_lead',
  },
  {
    name: 'models · new plan',
    path: '/settings/models?model=00000000-0000-4000-8000-000000003001&plan=new',
    role: 'team_lead',
  },
  {
    name: 'models · machines',
    path: '/settings/models?model=00000000-0000-4000-8000-000000003001&tab=machines',
    role: 'team_lead',
  },
  {
    name: 'models · add machine',
    path: '/settings/models?model=00000000-0000-4000-8000-000000003001&tab=machines&edit=new-machine',
    role: 'team_lead',
  },
  { name: 'guides', path: '/guides', role: 'team_lead' },
  // As minhas tarefas (#89): the real page per role, and the preview with Figma data.
  { name: 'my tasks (técnico)', path: '/my-tasks', role: 'tecnico' },
  { name: 'my tasks · preview', path: '/dev/my-tasks' },
  { name: 'my tasks · preview empty', path: '/dev/my-tasks?empty=1' },
  { name: 'my tasks · preview done', path: '/dev/my-tasks?group=done' },
  { name: 'my tasks · preview task', path: '/dev/my-tasks?panel=task&task=t1' },
  { name: 'my tasks · preview log form', path: '/dev/my-tasks?panel=task&task=t1&step=log' },
  { name: 'my tasks · preview logged', path: '/dev/my-tasks?panel=task&task=t1&step=done' },
  {
    name: 'my tasks · preview correct log',
    path: '/dev/my-tasks?panel=task&task=t1&step=correct&log=l1',
  },
  { name: 'guides (técnico)', path: '/guides', role: 'tecnico' },
  { name: 'guides · add guide', path: '/guides?edit=new', role: 'team_lead' },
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
  // Dev-only: Setores TL-08 / TL-09 with the Figma example data (#59).
  { name: 'sectors · preview', path: '/dev/sectors' },
  {
    name: 'sectors · preview sector',
    path: '/dev/sectors?sector=00000000-0000-4000-8000-0000000d1001',
  },
  {
    name: 'sectors · preview empty',
    path: '/dev/sectors?sector=00000000-0000-4000-8000-0000000d1003',
  },
  // Dev-only: the opening screen AC-07/09 and its slow state AC-08 (#40).
  { name: 'models · preview', path: '/dev/models' },
  {
    name: 'models · preview field',
    path: '/dev/models?model=00000000-0000-4000-8000-0000000d3002&field=leitura-do-contador',
  },
  { name: 'models · preview técnico', path: '/dev/models?as=tecnico' },
  { name: 'models · preview plans', path: '/dev/models?tab=plans' },
  { name: 'models · preview plan', path: '/dev/models?plan=p1' },
  { name: 'models · preview machines', path: '/dev/models?tab=machines' },
  // Dev-only: Guias TL-10 with the Figma example data (#63).
  { name: 'guides · preview', path: '/dev/guides' },
  {
    name: 'guides · preview video',
    path: '/dev/guides?guide=00000000-0000-4000-8000-0000000d9001',
  },
  {
    name: 'guides · preview pdf only',
    path: '/dev/guides?guide=00000000-0000-4000-8000-0000000d9002',
  },
  { name: 'guides · preview add', path: '/dev/guides?edit=new' },
  { name: 'guides · preview edit', path: '/dev/guides?edit=00000000-0000-4000-8000-0000000d9001' },
  { name: 'guides · preview técnico', path: '/dev/guides?as=tecnico&type=pdf' },
  {
    name: 'models · preview add machine',
    path: '/dev/models?tab=machines&edit=new-machine&area=00000000-0000-4000-8000-0000000d2002',
  },
  // Dev-only: an area's machines and the machine panel with the Figma example data (#64).
  { name: 'machines · preview', path: '/dev/machines' },
  {
    name: 'machines · preview panel',
    path: '/dev/machines?panel=machine&machine=00000000-0000-4000-8000-0000000d4004',
  },
  {
    name: 'machines · preview hours',
    path: '/dev/machines?panel=machine&machine=00000000-0000-4000-8000-0000000d4004&step=hours',
  },
  {
    name: 'machines · preview panel (técnico)',
    path: '/dev/machines?panel=machine&machine=00000000-0000-4000-8000-0000000d4004&as=tecnico',
  },
  { name: 'opening', path: '/dev/loading' },
  { name: 'opening · slow', path: '/dev/loading?phase=slow' },
]
