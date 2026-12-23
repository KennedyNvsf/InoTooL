import { describe, expect, it } from 'vitest'

import { installOffer, isAppleMobile, isSafari, type InstallContext } from './install-logic'

const base: InstallContext = {
  standalone: false,
  dismissed: false,
  canPrompt: false,
  appleMobile: false,
  safari: false,
}

const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
const IPHONE_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1'
const IPAD_DESKTOP_MODE =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15'
const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'

describe('installOffer', () => {
  it('uses the browser prompt when there is one', () => {
    expect(installOffer({ ...base, canPrompt: true })).toBe('prompt')
  })

  it('explains the home screen in Safari on iPhone and iPad', () => {
    expect(installOffer({ ...base, appleMobile: true, safari: true })).toBe('ios')
    expect(installOffer({ ...base, appleMobile: true, safari: false })).toBeNull()
  })

  it('offers nothing once installed or dismissed, or where it cannot install', () => {
    expect(installOffer({ ...base, canPrompt: true, standalone: true })).toBeNull()
    expect(installOffer({ ...base, canPrompt: true, dismissed: true })).toBeNull()
    expect(installOffer(base)).toBeNull()
  })
})

describe('device detection', () => {
  it('recognises iPhone and an iPad asking for the desktop site', () => {
    expect(isAppleMobile(IPHONE_SAFARI, 5)).toBe(true)
    expect(isAppleMobile(IPAD_DESKTOP_MODE, 5)).toBe(true)
    expect(isAppleMobile(IPAD_DESKTOP_MODE, 0)).toBe(false)
    expect(isAppleMobile(ANDROID_CHROME, 5)).toBe(false)
  })

  it('tells Safari from other iOS browsers', () => {
    expect(isSafari(IPHONE_SAFARI)).toBe(true)
    expect(isSafari(IPHONE_CHROME)).toBe(false)
    expect(isSafari(ANDROID_CHROME)).toBe(false)
  })
})
