/**
 * Browser API for custom ad events (Phase 3 ad components call this; nothing else should).
 *
 * Contract:
 *   trackAdEvent({ name, creativeId, placementKey, slotType, region, mediaType }): void
 *   - name: 'ad_impression' | 'ad_click' | 'ad_video_start' | 'ad_video_complete'
 *   - placementKey: placement id, `block:<blockId>`, `inread:<n>` or `interstitial`
 *   - region: 'top' | 'sidebar' | 'afterContent' | 'stickyFooter' | 'interstitial' | 'inread' | 'block'
 *   - mediaType: 'image' | 'video'
 *
 * Behaviour:
 *   - Fills ts, sessionId, path and pageType exactly like the tracker's other events, and follows every
 *     tracker rule: nothing is sent for signed-in users, DNT/GPC, bots or drafts (the tracker is then not
 *     mounted), and the consent mode is respected (queued until granted, dropped when denied).
 *   - Calls made before the lazy tracker chunk has loaded are queued (at most MAX_WAITING of them) and
 *     replayed with their original time and path. When the tracker never mounts they are never sent.
 *   - `ad_click` is flushed immediately with navigator.sendBeacon, so a click that navigates away is not
 *     lost (the batch timer would be too late). Other events leave on the normal 2 s batch, a full queue,
 *     or the pagehide / visibilitychange flush.
 *   - Never throws and never returns anything.
 */
import type { AdEventName, AdMediaType, AdRegion } from '../events'
import { getTracker, withTracker } from './bridge'

export type { AdEventName }

export interface AdEventInput {
  name: AdEventName
  creativeId: string
  /** Placement id, `block:<blockId>`, `inread:<n>` or `interstitial`. */
  placementKey: string
  /** Slot type name, e.g. banner300x250. */
  slotType: string
  region: AdRegion
  mediaType: AdMediaType
}

/** Upper bound of calls held while the tracker chunk loads (or never loads). */
export const MAX_WAITING = 50
let waiting = 0

export function trackAdEvent(input: AdEventInput): void {
  try {
    const at = Date.now()
    const path = typeof window !== 'undefined' ? window.location.pathname : undefined
    const tracker = getTracker()
    if (tracker) {
      tracker.trackAd(input, at, path)
      return
    }
    if (waiting >= MAX_WAITING) return
    waiting++
    withTracker((ready) => {
      waiting = Math.max(0, waiting - 1)
      try {
        ready.trackAd(input, at, path)
      } catch {
        // never affects the page
      }
    })
  } catch {
    // never affects the page
  }
}

/** Test helper. */
export function resetAdQueue(): void {
  waiting = 0
}
