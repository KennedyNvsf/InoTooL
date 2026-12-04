import { PlaceholderPage, placeholderMetadata } from '@/features/shell/placeholder-page'

export function generateMetadata() {
  return placeholderMetadata('profile')
}

export default function ProfilePage() {
  return <PlaceholderPage section="profile" />
}
