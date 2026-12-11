import { RANGE_PRESETS, type AnalyticsQuery, type AnalyticsRange, type RangePreset } from './types'

const DAY_MS = 24 * 60 * 60 * 1000
export const DEFAULT_PRESET: RangePreset = '30d'
export const MAX_RANGE_DAYS = 366
export const DEFAULT_LIMIT = 10
export const MAX_LIMIT = 50

const PRESET_DAYS: Record<RangePreset, number> = { '7d': 7, '30d': 30, '90d': 90 }

export function isRangePreset(value: unknown): value is RangePreset {
  return typeof value === 'string' && (RANGE_PRESETS as readonly string[]).includes(value)
}

/** Start of the next UTC day after `now`: ranges end there, so a range is stable for the whole day. */
function endOfToday(now: number): number {
  const d = new Date(now)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1)
}

/** A preset range of whole UTC days ending today (inclusive). Stable within a day, which makes it cacheable. */
export function presetRange(preset: RangePreset, now: number = Date.now()): AnalyticsRange {
  const days = PRESET_DAYS[preset]
  const to = endOfToday(now)
  return { days, from: new Date(to - days * DAY_MS).toISOString(), preset, to: new Date(to).toISOString() }
}

/** A custom range from two dates (YYYY-MM-DD or ISO). Clamped to MAX_RANGE_DAYS and to today. Null when invalid. */
export function customRange(from: string, to: string, now: number = Date.now()): AnalyticsRange | null {
  const start = Date.parse(from)
  const endInput = Date.parse(to)
  if (!Number.isFinite(start) || !Number.isFinite(endInput)) return null
  const startDay = Date.UTC(new Date(start).getUTCFullYear(), new Date(start).getUTCMonth(), new Date(start).getUTCDate())
  const endDay = Math.min(endOfToday(now), Date.UTC(new Date(endInput).getUTCFullYear(), new Date(endInput).getUTCMonth(), new Date(endInput).getUTCDate() + 1))
  if (endDay <= startDay) return null
  const days = Math.min(MAX_RANGE_DAYS, Math.round((endDay - startDay) / DAY_MS))
  return { days, from: new Date(endDay - days * DAY_MS).toISOString(), preset: 'custom', to: new Date(endDay).toISOString() }
}

/** The period of equal length right before `range` (for growth comparisons). */
export function previousRange(range: AnalyticsRange): AnalyticsRange {
  const from = Date.parse(range.from)
  return {
    days: range.days,
    from: new Date(from - range.days * DAY_MS).toISOString(),
    preset: range.preset,
    to: range.from,
  }
}

/** Every UTC day (YYYY-MM-DD) in the range, oldest first. */
export function rangeDays(range: AnalyticsRange): string[] {
  const out: string[] = []
  for (let t = Date.parse(range.from); t < Date.parse(range.to); t += DAY_MS) out.push(new Date(t).toISOString().slice(0, 10))
  return out
}

export function clampLimit(value: unknown, fallback = DEFAULT_LIMIT): number {
  const n = typeof value === 'string' ? Number.parseInt(value, 10) : typeof value === 'number' ? value : NaN
  if (!Number.isFinite(n)) return fallback
  return Math.min(MAX_LIMIT, Math.max(1, Math.round(n)))
}

const SLUG_RE = /^[\p{L}\p{N}_-]{1,200}$/u
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/

/** Builds a safe query from loose input (URL search params, server action form data). */
export function buildQuery(
  input: { category?: unknown; from?: unknown; limit?: unknown; postId?: unknown; range?: unknown; to?: unknown },
  now: number = Date.now(),
): AnalyticsQuery {
  let range: AnalyticsRange | null = null
  if (input.range === 'custom' && typeof input.from === 'string' && typeof input.to === 'string') {
    range = customRange(input.from, input.to, now)
  }
  range ??= presetRange(isRangePreset(input.range) ? input.range : DEFAULT_PRESET, now)
  const query: AnalyticsQuery = { limit: clampLimit(input.limit), range }
  if (typeof input.category === 'string' && SLUG_RE.test(input.category)) query.category = input.category
  const postId = typeof input.postId === 'number' ? String(input.postId) : input.postId
  if (typeof postId === 'string' && ID_RE.test(postId)) query.postId = postId
  return query
}

/** Human label, e.g. "Last 30 days". */
export function rangeLabel(range: AnalyticsRange): string {
  if (range.preset !== 'custom') return `Last ${range.days} days`
  const fmt = (iso: string) => new Date(iso).toLocaleDateString('en', { day: 'numeric', month: 'short', timeZone: 'UTC', year: 'numeric' })
  return `${fmt(range.from)} – ${fmt(new Date(Date.parse(range.to) - DAY_MS).toISOString())}`
}
