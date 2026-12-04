import { PlaceholderPage, placeholderMetadata } from '@/features/shell/placeholder-page'

export function generateMetadata() {
  return placeholderMetadata('myTasks')
}

export default function MyTasksPage() {
  return <PlaceholderPage section="myTasks" />
}
