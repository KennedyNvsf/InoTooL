import type { ReactNode } from 'react'

type PageHeaderProps = {
  /** Parent, as a mono overline: the sector above an area («LAMINADORES»). */
  overline?: string
  title: string
  /** One line with real counts: «9 máquinas · 2 a vencer · 1 em atraso». */
  summary?: string
  /** At most one primary action, after any secondary ones. */
  actions?: ReactNode
}

/**
 * Top of every main view (Figma Page header 23:134): overline, title (the page's only H1),
 * summary and actions on the right. On phones the actions wrap under the text.
 */
export function PageHeader({ overline, title, summary, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-4 tablet:flex-row tablet:items-end tablet:gap-6">
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        {overline ? <p className="type-overline text-text-tertiary">{overline}</p> : null}
        <h1 className="type-m-title text-text-primary tablet:type-title-l">{title}</h1>
        {summary ? (
          <p className="type-m-body text-text-secondary tablet:type-body">{summary}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  )
}
