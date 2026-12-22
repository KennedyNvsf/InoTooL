import type { ReactNode } from 'react'

/** Moving between rail sections cross-fades the content (150 ms), nothing slides (Figma 19:54). */
export default function PagesTemplate({ children }: { children: ReactNode }) {
  return <div className="flex animate-fade-in flex-col gap-5">{children}</div>
}
