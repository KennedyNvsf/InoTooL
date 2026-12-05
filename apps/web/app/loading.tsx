import { OpeningScreen } from '@/features/shell/opening-screen'

/** While a page is on its way (app start, a slow server): AC-07/AC-09, then AC-08 after 8 s. */
export default function Loading() {
  return <OpeningScreen />
}
