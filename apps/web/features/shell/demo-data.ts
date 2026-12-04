import type { HealthState } from '@inotool/domain'

/**
 * Static demo floor for the app shell (ticket #7): no database until M3. Names follow the
 * Figma screens (Laminadores, Contínuos; F1 · Lam3). Machine names repeat across areas, so
 * the id carries the area and every label outside the tree shows the area prefix.
 */
export type DemoMachine = {
  id: string
  /** Name within its area, e.g. "Lam3". */
  name: string
  model: string
  health: HealthState
  /** Last maintenance, ISO date (displayed in Europe/Lisbon). */
  lastDone: string
  /** Days and operating hours to the next maintenance; null when there is no plan. */
  nextInDays: number | null
  nextInHours: number | null
  assignee: { initials: string; name: string } | null
}

export type DemoArea = {
  id: string
  name: string
  /** Prefix shown before machine names outside the tree: "F1". */
  prefix: string
  machines: DemoMachine[]
}

export type DemoSector = { id: string; name: string; areas: DemoArea[] }

const jf = { initials: 'JF', name: 'J. Ferreira' }
const sp = { initials: 'SP', name: 'S. Pinto' }
const rc = { initials: 'RC', name: 'R. Costa' }

export const DEMO_SECTORS: readonly DemoSector[] = [
  {
    id: 'laminadores',
    name: 'Laminadores',
    areas: [
      {
        id: 'lam-f1',
        name: 'Fiação 1',
        prefix: 'F1',
        machines: [
          {
            id: 'lam-f1-lam1',
            name: 'Lam1',
            model: 'Laminador · Rieter',
            health: 'ok',
            lastDone: '2026-11-20',
            nextInDays: 24,
            nextInHours: 410,
            assignee: jf,
          },
          {
            id: 'lam-f1-lam2',
            name: 'Lam2',
            model: 'Laminador · Rieter',
            health: 'ok',
            lastDone: '2026-11-26',
            nextInDays: 30,
            nextInHours: 520,
            assignee: jf,
          },
          {
            id: 'lam-f1-lam3',
            name: 'Lam3',
            model: 'Laminador · Rieter',
            health: 'due_soon',
            lastDone: '2026-10-08',
            nextInDays: 3,
            nextInHours: 120,
            assignee: jf,
          },
          {
            id: 'lam-f1-lam4',
            name: 'Lam4',
            model: 'Laminador · Rieter',
            health: 'overdue',
            lastDone: '2026-09-14',
            nextInDays: -2,
            nextInHours: null,
            assignee: sp,
          },
          {
            id: 'lam-f1-lam5',
            name: 'Lam5',
            model: 'Laminador · Trützschler',
            health: 'no_plan',
            lastDone: '2026-07-02',
            nextInDays: null,
            nextInHours: null,
            assignee: null,
          },
        ],
      },
      {
        id: 'lam-f2',
        name: 'Fiação 2',
        prefix: 'F2',
        machines: [
          {
            id: 'lam-f2-lam1',
            name: 'Lam1',
            model: 'Laminador · Rieter',
            health: 'ok',
            lastDone: '2026-11-18',
            nextInDays: 12,
            nextInHours: 260,
            assignee: rc,
          },
          {
            id: 'lam-f2-lam2',
            name: 'Lam2',
            model: 'Laminador · Rieter',
            health: 'due_soon',
            lastDone: '2026-10-21',
            nextInDays: 5,
            nextInHours: 90,
            assignee: rc,
          },
        ],
      },
    ],
  },
  {
    id: 'continuos',
    name: 'Contínuos',
    areas: [
      {
        id: 'cont-f2',
        name: 'Fiação 2',
        prefix: 'F2',
        machines: [
          {
            id: 'cont-f2-cont3',
            name: 'Cont3',
            model: 'Contínuo · Rieter',
            health: 'ok',
            lastDone: '2026-11-29',
            nextInDays: 40,
            nextInHours: 700,
            assignee: sp,
          },
          {
            id: 'cont-f2-cont4',
            name: 'Cont4',
            model: 'Contínuo · Rieter',
            health: 'due_soon',
            lastDone: '2026-09-30',
            nextInDays: 2,
            nextInHours: 48,
            assignee: jf,
          },
        ],
      },
    ],
  },
]

export function findArea(areaId: string | undefined): { sector: DemoSector; area: DemoArea } {
  for (const sector of DEMO_SECTORS) {
    const area = sector.areas.find((candidate) => candidate.id === areaId)
    if (area) return { sector, area }
  }
  const sector = DEMO_SECTORS[0]
  const area = sector?.areas[0]
  if (!sector || !area) throw new Error('Demo data has no areas')
  return { sector, area }
}

export function findMachine(
  machineId: string | null | undefined,
): { sector: DemoSector; area: DemoArea; machine: DemoMachine } | null {
  for (const sector of DEMO_SECTORS) {
    for (const area of sector.areas) {
      const machine = area.machines.find((candidate) => candidate.id === machineId)
      if (machine) return { sector, area, machine }
    }
  }
  return null
}

/** Machines in a sector, for the tree count. */
export function machineCount(sector: DemoSector): number {
  return sector.areas.reduce((total, area) => total + area.machines.length, 0)
}
