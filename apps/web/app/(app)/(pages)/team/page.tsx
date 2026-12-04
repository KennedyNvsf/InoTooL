import { PlaceholderPage, placeholderMetadata } from '@/features/shell/placeholder-page'

export function generateMetadata() {
  return placeholderMetadata('team')
}

export default function TeamPage() {
  return <PlaceholderPage section="team" />
}
