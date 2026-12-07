/**
 * Merging a theme's `appearanceDefaults` into the stored Appearance settings without ever
 * overwriting an editor's choice. Pure functions, no Payload imports (unit tested).
 */
type Json = Record<string, unknown>

const isPlainObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Dotted-path leaves of a nested object. */
export function flattenLeaves(input: unknown, prefix = ''): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  if (!isPlainObject(input)) return out
  for (const [key, value] of Object.entries(input)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (isPlainObject(value)) Object.assign(out, flattenLeaves(value, path))
    else out[path] = value
  }
  return out
}

/** A value counts as "not chosen by an editor" when it is unset, empty, or still the schema default. */
function isUntouched(current: unknown, schemaDefault: unknown): boolean {
  if (current === undefined || current === null || current === '') return true
  return schemaDefault !== undefined && current === schemaDefault
}

/**
 * Returns the nested patch of recommended values that may be applied: only keys whose current
 * value is unset or still equals the plugin's default. `schemaDefaults` is keyed by dotted path.
 */
export function mergeAppearanceDefaults(
  current: unknown,
  recommended: unknown,
  schemaDefaults: Record<string, unknown>,
): { applied: string[]; patch: Json } {
  const currentLeaves = flattenLeaves(current)
  const patch: Json = {}
  const applied: string[] = []

  for (const [path, value] of Object.entries(flattenLeaves(recommended))) {
    if (!isUntouched(currentLeaves[path], schemaDefaults[path])) continue
    if (currentLeaves[path] === value) continue
    applied.push(path)
    let target = patch
    const parts = path.split('.')
    for (const part of parts.slice(0, -1)) {
      target = (target[part] ??= {}) as Json
    }
    target[parts[parts.length - 1]] = value
  }
  return { applied, patch }
}

/** Deep merge of `patch` over `base` (objects merge, everything else is replaced). */
export function deepMerge(base: unknown, patch: unknown): unknown {
  if (!isPlainObject(base) || !isPlainObject(patch)) return patch
  const out: Json = { ...base }
  for (const [key, value] of Object.entries(patch)) out[key] = deepMerge(base[key], value)
  return out
}

type FieldLike = {
  defaultValue?: unknown
  fields?: FieldLike[]
  name?: string
  tabs?: { fields?: FieldLike[]; name?: string }[]
  type?: string
}

/** Collects `defaultValue`s of a Payload field tree by dotted path (static defaults only). */
export function collectFieldDefaults(fields: FieldLike[] | undefined, prefix = ''): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const field of fields ?? []) {
    const path = field.name ? (prefix ? `${prefix}.${field.name}` : field.name) : prefix
    if (field.type === 'tabs') {
      for (const tab of field.tabs ?? []) {
        const tabPath = tab.name ? (prefix ? `${prefix}.${tab.name}` : tab.name) : prefix
        Object.assign(out, collectFieldDefaults(tab.fields, tabPath))
      }
    } else if (field.fields) {
      Object.assign(out, collectFieldDefaults(field.fields, path))
    } else if (field.name && field.defaultValue !== undefined && typeof field.defaultValue !== 'function') {
      out[path] = field.defaultValue
    }
  }
  return out
}
