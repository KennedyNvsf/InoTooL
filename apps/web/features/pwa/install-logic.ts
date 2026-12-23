/**
 * Whether to offer installing InoTooL (#97, design request R2, ADR-001), and how:
 * - `prompt`: the browser offered it (`beforeinstallprompt`, Chrome and Edge on Android and
 *   desktop), so «Instalar» opens the browser's own dialog;
 * - `ios`: Safari on iPhone and iPad has no prompt, so the banner explains Share → Add to Home
 *   Screen (also what web push needs there, #96);
 * - null: already installed (standalone), dismissed on this device, or nothing to offer.
 */
export type InstallOffer = 'prompt' | 'ios' | null

export type InstallContext = {
  standalone: boolean
  dismissed: boolean
  /** The browser fired `beforeinstallprompt` and it hasn't been used. */
  canPrompt: boolean
  /** iPhone or iPad (iPadOS reports a Mac with touch). */
  appleMobile: boolean
  /** Safari itself: other iOS browsers can't add to the home screen before iOS 16.4. */
  safari: boolean
}

export function installOffer(context: InstallContext): InstallOffer {
  if (context.standalone || context.dismissed) return null
  if (context.canPrompt) return 'prompt'
  if (context.appleMobile && context.safari) return 'ios'
  return null
}

/** Remembered per device (brief: «dismissible, remembered per device»); not per person. */
export const INSTALL_DISMISSED_KEY = 'inotool:install-dismissed'

export function isAppleMobile(userAgent: string, maxTouchPoints: number): boolean {
  return (
    /iPad|iPhone|iPod/.test(userAgent) || (userAgent.includes('Macintosh') && maxTouchPoints > 1)
  )
}

/** Safari, not Chrome, Firefox or Edge for iOS (which say CriOS, FxiOS, EdgiOS). */
export function isSafari(userAgent: string): boolean {
  return userAgent.includes('Safari/') && !/CriOS|FxiOS|EdgiOS|OPiOS|Chrome\//.test(userAgent)
}
