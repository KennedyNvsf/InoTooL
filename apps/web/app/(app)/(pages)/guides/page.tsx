import { PlaceholderPage, placeholderMetadata } from '@/features/shell/placeholder-page'

export function generateMetadata() {
  return placeholderMetadata('guides')
}

export default function GuidesPage() {
  return <PlaceholderPage section="guides" />
}
