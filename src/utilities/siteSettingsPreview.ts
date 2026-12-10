/**
 * Unsaved Site settings edits for the admin live preview.
 *
 * The admin posts the whole form to /next/preview-state while an administrator types. The values are
 * whitelisted and coerced here, kept per user for a short time, and merged over the saved settings
 * ONLY for draft-mode requests from that same signed-in user (see loadChrome). Saving clears them.
 *
 * The store is in memory on `globalThis` (route handlers and pages can be bundled separately in dev).
 * That is fine for the single-node SQLite deployment; a multi-node setup would need a shared store.
 */

export const OVERRIDE_TTL_MS = 5 * 60 * 1000
export const MAX_OVERRIDE_USERS = 50

type Kind = 'bool' | 'number' | 'relation' | 'select' | 'text'

/** Display-relevant fields only. Moderation keyword lists and anything else are never accepted. */
const FIELDS: Record<string, { kind: Kind; max?: number; min?: number; options?: string[]; length?: number }> = {
  commentsEnabled: { kind: 'bool' },
  dateFormat: { kind: 'select', options: ['long', 'medium', 'short', 'iso'] },
  discourageSearchEngines: { kind: 'bool' },
  footerText: { kind: 'text', length: 2000 },
  homepage: { kind: 'relation' },
  homepageDisplays: { kind: 'select', options: ['latestPosts', 'staticPage'] },
  language: { kind: 'text', length: 35 },
  logo: { kind: 'relation' },
  postsPage: { kind: 'relation' },
  postsPerPage: { kind: 'number', max: 100, min: 1 },
  showAdminLink: { kind: 'bool' },
  showTaglineInHeader: { kind: 'bool' },
  siteIcon: { kind: 'relation' },
  siteTitle: { kind: 'text', length: 200 },
  tagline: { kind: 'text', length: 500 },
  timezone: { kind: 'text', length: 64 },
}

export const OVERRIDE_KEYS = Object.keys(FIELDS)
export const RELATION_KEYS = OVERRIDE_KEYS.filter((key) => FIELDS[key].kind === 'relation')
/** Upload fields whose id must be resolved to a media document. */
export const MEDIA_KEYS = ['logo', 'siteIcon'] as const

export type SettingsOverride = Record<string, string | number | boolean | null>

function relationId(value: unknown): number | string | null {
  const raw = value && typeof value === 'object' && 'id' in value ? (value as { id: unknown }).id : value
  if (typeof raw === 'number' && Number.isInteger(raw) && raw > 0) return raw
  if (typeof raw === 'string' && /^\d{1,12}$/.test(raw)) return Number(raw)
  return null
}

/** Keeps only known keys with values of the right type. Unknown keys and bad values are dropped. */
export function sanitizeOverride(input: unknown): SettingsOverride {
  const out: SettingsOverride = {}
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out
  const data = input as Record<string, unknown>
  for (const key of OVERRIDE_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(data, key)) continue
    const spec = FIELDS[key]
    const value = data[key]
    switch (spec.kind) {
      case 'bool':
        if (typeof value === 'boolean') out[key] = value
        break
      case 'number': {
        const n = typeof value === 'string' && value.trim() ? Number(value) : value
        if (typeof n === 'number' && Number.isFinite(n)) out[key] = Math.min(spec.max ?? n, Math.max(spec.min ?? n, Math.floor(n)))
        break
      }
      case 'relation': {
        if (value === null || value === undefined || value === '') out[key] = null
        else {
          const id = relationId(value)
          if (id !== null) out[key] = id as number
        }
        break
      }
      case 'select':
        if (typeof value === 'string' && spec.options?.includes(value)) out[key] = value
        break
      case 'text':
        if (typeof value === 'string') out[key] = value.slice(0, spec.length ?? 500)
        else if (value === null) out[key] = ''
        break
    }
  }
  return out
}

/** Shallow merge: override keys win. Relation keys are replaced by `resolved` values when present. */
export function mergeSettings<T extends object>(saved: T, override: SettingsOverride, resolved: Record<string, unknown> = {}): T {
  const merged: Record<string, unknown> = { ...(saved as Record<string, unknown>) }
  for (const [key, value] of Object.entries(override)) merged[key] = key in resolved ? resolved[key] : value
  return merged as T
}

type Entry = { at: number; values: SettingsOverride }
type Store = Map<string, Entry>

const g = globalThis as typeof globalThis & { __siteSettingsPreview?: Store }
const store = (): Store => (g.__siteSettingsPreview ??= new Map())

export function setOverride(userId: number | string, values: SettingsOverride, now = Date.now()): void {
  const map = store()
  for (const [id, entry] of map) if (now - entry.at > OVERRIDE_TTL_MS) map.delete(id)
  map.delete(String(userId))
  map.set(String(userId), { at: now, values })
  while (map.size > MAX_OVERRIDE_USERS) map.delete(map.keys().next().value as string)
}

export function getOverride(userId: number | string, now = Date.now()): SettingsOverride | null {
  const map = store()
  const entry = map.get(String(userId))
  if (!entry) return null
  if (now - entry.at > OVERRIDE_TTL_MS) {
    map.delete(String(userId))
    return null
  }
  return entry.values
}

export function clearOverrides(): void {
  store().clear()
}
