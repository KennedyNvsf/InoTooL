/**
 * What the service worker shows for a push (#96): the dispatcher sends `{ title, body, url, tag }`
 * (`renderPush`). Kept apart from the worker so it is unit-tested.
 */
export type ShownPush = { title: string; body: string; url: string; tag: string }

function text(value: unknown, max: number): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.slice(0, max) : null
}

/** The push's data, or null when it isn't ours (nothing is shown). */
export function parsePush(data: unknown): ShownPush | null {
  if (typeof data !== 'object' || data === null) return null
  const record = data as Record<string, unknown>
  const title = text(record['title'], 120)
  const body = text(record['body'], 500)
  if (!title || !body) return null
  return {
    title,
    body,
    url: text(record['url'], 500) ?? '/',
    tag: text(record['tag'], 120) ?? 'inotool',
  }
}

/**
 * Where a tap goes: the push's link if it is on this app, else the home page. A push can only
 * come from our server (VAPID), but the worker never opens another site whatever it receives.
 */
export function pushTarget(url: unknown, origin: string): string {
  if (typeof url !== 'string') return '/'
  try {
    const target = new URL(url, origin)
    return target.origin === origin ? `${target.pathname}${target.search}` : '/'
  } catch {
    return '/'
  }
}
