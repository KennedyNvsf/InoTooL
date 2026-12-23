/**
 * Whether this browser can receive web push, and why not (#96, brief §11): iPhone and iPad only
 * once InoTooL is added to the home screen (iOS 16.4+).
 */
export type PushSupport = 'supported' | 'unsupported' | 'needsInstall' | 'denied'

export type PushEnvironment = {
  hasServiceWorker: boolean
  hasPushManager: boolean
  hasNotification: boolean
  permission: 'default' | 'granted' | 'denied' | null
  isAppleMobile: boolean
  isStandalone: boolean
}

export function pushSupport(env: PushEnvironment): PushSupport {
  if (env.isAppleMobile && !env.isStandalone) return 'needsInstall'
  if (!env.hasServiceWorker || !env.hasPushManager || !env.hasNotification) return 'unsupported'
  if (env.permission === 'denied') return 'denied'
  return 'supported'
}

/** The VAPID public key (base64url) as the bytes `PushManager.subscribe` takes. */
export function vapidKeyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = base64url
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(base64url.length / 4) * 4, '=')
  const raw = atob(padded)
  const bytes = new Uint8Array(new ArrayBuffer(raw.length))
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index)
  return bytes
}
