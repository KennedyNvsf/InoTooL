import type { ReactNode } from 'react'

import { getGuides } from '@/features/guides/queries'
import { GuidesSidebar } from '@/features/guides/guides-sidebar'
import { guideCards } from '@/features/guides/types'
import { getModels } from '@/features/models/queries'
import { ShellMain } from '@/features/shell/shell-main'

/** Guias (Figma TL-10 161:3246): the library's filters beside the content (desktop). */
export default async function GuidesLayout({ children }: { children: ReactNode }) {
  const [guides, models] = await Promise.all([getGuides(), getModels()])
  const cards = guideCards(guides)
  return (
    <>
      <GuidesSidebar
        total={cards.length}
        models={models.flatMap((model) => {
          const count = cards.filter((card) => card.guide.templateId === model.id).length
          return count > 0 ? [{ id: model.id, name: model.name, count }] : []
        })}
        pdf={cards.filter((card) => card.kind === 'pdf').length}
        video={cards.filter((card) => card.kind === 'video').length}
      />
      <ShellMain>{children}</ShellMain>
    </>
  )
}
