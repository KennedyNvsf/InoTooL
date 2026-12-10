import { redirect } from 'next/navigation'

/** Definições opens on its first section, the machine models. */
export default function SettingsPage() {
  redirect('/settings/models')
}
