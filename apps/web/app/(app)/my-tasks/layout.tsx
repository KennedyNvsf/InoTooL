import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'

import { ShellMain } from '@/features/shell/shell-main'
import { getMyTasks } from '@/features/tasks/queries'
import { TasksSidebar } from '@/features/tasks/tasks-sidebar'
import { getCurrentPerson } from '@/lib/auth/current-person'

/** As minhas tarefas (Figma TC-08 65:1080): the filters beside the list (desktop). */
export default async function MyTasksLayout({ children }: { children: ReactNode }) {
  const me = await getCurrentPerson()
  if (!me) redirect('/sign-in')
  const tasks = await getMyTasks(me)
  const sector = tasks.sectors.reduce((sum, group) => sum + group.tasks.length, 0)
  return (
    <>
      <TasksSidebar
        counts={{
          all: tasks.today.length + tasks.upcoming.length + sector,
          today: tasks.today.length,
          upcoming: tasks.upcoming.length,
          sector,
          done: tasks.doneThisWeek.length,
        }}
        access={tasks.access}
      />
      <ShellMain>{children}</ShellMain>
    </>
  )
}
