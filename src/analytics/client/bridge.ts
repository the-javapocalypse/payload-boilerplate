/**
 * Connects core components to the lazily loaded tracker. Child effects (TrackArticle) run before the
 * root's, and the tracker chunk loads asynchronously, so calls made before it exists are queued.
 */
import type { Tracker } from './tracker'

let current: Tracker | null = null
const pending = new Set<(tracker: Tracker) => void>()

/** Runs `fn` now or once the tracker exists. Returns a cancel function for not-yet-run calls. */
export function withTracker(fn: (tracker: Tracker) => void): () => void {
  if (current) {
    fn(current)
    return () => undefined
  }
  pending.add(fn)
  return () => {
    pending.delete(fn)
  }
}

export function setTracker(tracker: Tracker | null): void {
  current = tracker
  if (!tracker) return
  for (const fn of [...pending]) {
    pending.delete(fn)
    fn(tracker)
  }
}

export function getTracker(): Tracker | null {
  return current
}

/** Test helper. */
export function resetBridge(): void {
  current = null
  pending.clear()
}
