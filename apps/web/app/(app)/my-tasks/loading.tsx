import { getTranslations } from 'next-intl/server'

/** TC-10 (Figma 163:1245): the groups' shape while the tasks load. */
export default async function MyTasksLoading() {
  const t = await getTranslations('tasks')
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <span className="sr-only" role="status">
        {t('loading')}
      </span>
      {[1, 2, 1].map((rows, group) => (
        <div key={group} className="flex flex-col gap-2" aria-hidden="true">
          <span className="h-2.5 w-24 animate-skeleton rounded-full bg-bg-muted" />
          {Array.from({ length: rows }, (_, row) => (
            <span
              key={row}
              className="h-24 animate-skeleton rounded-md bg-bg-subtle desktop:h-14"
            />
          ))}
        </div>
      ))}
    </div>
  )
}
