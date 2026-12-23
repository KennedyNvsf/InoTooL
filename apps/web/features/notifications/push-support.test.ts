import { describe, expect, it } from 'vitest'

import { pushSupport, vapidKeyBytes, type PushEnvironment } from './push-support'

const chrome: PushEnvironment = {
  hasServiceWorker: true,
  hasPushManager: true,
  hasNotification: true,
  permission: 'default',
  isAppleMobile: false,
  isStandalone: false,
}

describe('pushSupport', () => {
  it('works in a browser with push', () => {
    expect(pushSupport(chrome)).toBe('supported')
  })

  it('asks iPhone and iPad to add the app to the home screen first', () => {
    expect(pushSupport({ ...chrome, isAppleMobile: true })).toBe('needsInstall')
    expect(pushSupport({ ...chrome, isAppleMobile: true, isStandalone: true })).toBe('supported')
  })

  it('says when the browser has no push or the person blocked it', () => {
    expect(pushSupport({ ...chrome, hasPushManager: false })).toBe('unsupported')
    expect(pushSupport({ ...chrome, permission: 'denied' })).toBe('denied')
  })
})

describe('vapidKeyBytes', () => {
  it('decodes base64url without padding', () => {
    expect(Array.from(vapidKeyBytes('AQID_-8'))).toEqual([1, 2, 3, 255, 239])
  })
})
