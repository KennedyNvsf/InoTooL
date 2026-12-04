import { PlaceholderPage, placeholderMetadata } from '@/features/shell/placeholder-page'

export function generateMetadata() {
  return placeholderMetadata('overview')
}

export default function OverviewPage() {
  return <PlaceholderPage section="overview" />
}
