/** sessionStorage key shared by the Google and the custom interstitial: either one counts as "seen". */
export const INTERSTITIAL_SEEN_KEY = 'ads:interstitial-seen'

/** `true` when `oncePerSession` is on and an interstitial was already shown in this browser session. Storage errors count as "not seen". */
export function interstitialSeen(win: Window, oncePerSession: boolean): boolean {
  if (!oncePerSession) return false
  try {
    return win.sessionStorage.getItem(INTERSTITIAL_SEEN_KEY) === '1'
  } catch {
    return false
  }
}

/** Remembers that an interstitial was shown (only when `oncePerSession` is on). */
export function markInterstitialSeen(win: Window, oncePerSession: boolean): void {
  if (!oncePerSession) return
  try {
    win.sessionStorage.setItem(INTERSTITIAL_SEEN_KEY, '1')
  } catch {
    // Storage blocked: the cap cannot be remembered.
  }
}
