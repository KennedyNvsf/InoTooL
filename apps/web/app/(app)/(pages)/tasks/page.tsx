import { PlaceholderPage, placeholderMetadata } from '@/features/shell/placeholder-page'

export function generateMetadata() {
  return placeholderMetadata('tasks')
}

export default function TasksPage() {
  return <PlaceholderPage section="tasks" />
}
