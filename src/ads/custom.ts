import type { CustomAdCreative } from './types'

/** `true` when `now` (ms) is inside the creative's schedule: `startAt <= now < endAt`, either end optional. */
export function isLive(creative: Pick<CustomAdCreative, 'endAt' | 'startAt'>, now: number): boolean {
  const start = creative.startAt ? Date.parse(creative.startAt) : NaN
  const end = creative.endAt ? Date.parse(creative.endAt) : NaN
  if (!Number.isNaN(start) && now < start) return false
  if (!Number.isNaN(end) && now >= end) return false
  return true
}

const weightOf = (creative: Pick<CustomAdCreative, 'weight'>) =>
  Number.isFinite(creative.weight) && creative.weight > 0 ? creative.weight : 1

/**
 * Picks one creative: those live at `now`, then weighted random (`random()` is in [0, 1)). Ids in
 * `avoid` are skipped while any other live creative exists, so several slots of one page show
 * different ads when the pool allows. `null` when nothing is live.
 */
export function pickCreative(
  pool: CustomAdCreative[],
  { avoid, now, random }: { avoid?: ReadonlySet<string>; now: number; random: () => number },
): CustomAdCreative | null {
  const live = pool.filter((creative) => isLive(creative, now))
  if (!live.length) return null
  const fresh = avoid?.size ? live.filter((creative) => !avoid.has(creative.id)) : live
  const candidates = fresh.length ? fresh : live
  const total = candidates.reduce((sum, creative) => sum + weightOf(creative), 0)
  let point = Math.min(Math.max(random(), 0), 0.999999999) * total
  for (const creative of candidates) {
    point -= weightOf(creative)
    if (point < 0) return creative
  }
  return candidates[candidates.length - 1]
}
