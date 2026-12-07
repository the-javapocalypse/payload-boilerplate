/** Pure logic for redirects: path normalising, rule maps and slug-change planning. */

export type RedirectRule = { status: number; to: string }
export type RedirectMap = Record<string, RedirectRule>

export type StoredRedirect = {
  from: string
  id: number | string
  to: { reference?: { relationTo: string; value: number | string | { id: number | string } } | null; type?: string | null; url?: string | null }
  type?: string | null
}

/** Lookup key: decoded path, no query, no trailing slash (except "/"), lowercase-insensitive no. */
export function normalizePath(input: string): string {
  let path = input.trim()
  const hash = path.search(/[?#]/)
  if (hash >= 0) path = path.slice(0, hash)
  try {
    path = decodeURI(path)
  } catch {
    // keep the raw path
  }
  if (!path.startsWith('/')) path = `/${path}`
  path = path.replace(/\/{2,}/g, '/')
  return path.length > 1 ? path.replace(/\/+$/, '') : path
}

export function redirectStatus(type: string | null | undefined): number {
  const code = Number(type)
  return [301, 302, 303, 307, 308].includes(code) ? code : 301
}

/**
 * Builds the `from -> {to, status}` map. `resolveReference` turns a populated reference into the
 * doc's current public path (null when it has none, e.g. unpublished). Rules that would redirect
 * to themselves are dropped, and chains are collapsed (A -> B -> C becomes A -> C).
 */
export function buildRedirectMap(
  redirects: StoredRedirect[],
  resolveReference: (reference: NonNullable<StoredRedirect['to']['reference']>) => string | null,
): RedirectMap {
  const map: RedirectMap = {}
  for (const redirect of redirects) {
    if (typeof redirect.from !== 'string' || !redirect.from.trim()) continue
    let to: string | null = null
    if (redirect.to?.type === 'custom') to = redirect.to.url?.trim() || null
    else if (redirect.to?.reference) to = resolveReference(redirect.to.reference)
    if (!to) continue
    map[normalizePath(redirect.from)] = { status: redirectStatus(redirect.type), to }
  }

  for (const [from, rule] of Object.entries(map)) {
    let target = rule.to
    const seen = new Set([from])
    while (!/^https?:\/\//i.test(target)) {
      const key = normalizePath(target)
      if (seen.has(key)) {
        target = ''
        break
      }
      seen.add(key)
      const next = map[key]
      if (!next) break
      target = next.to
    }
    if (!target || (!/^https?:\/\//i.test(target) && normalizePath(target) === from)) delete map[from]
    else map[from] = { ...rule, to: target }
  }
  return map
}

export type SlugChangePlan = {
  /** Redirects whose source is now a live URL: delete them (they would shadow or loop). */
  deleteIds: Array<number | string>
  /** Custom-URL redirects that pointed at the old path: re-point them to the new path. */
  retargetIds: Array<number | string>
  /** An existing redirect that already has `from === oldPath`: point it at the doc. */
  reuseId: number | string | null
  /** True when a brand-new redirect from the old path must be created. */
  create: boolean
}

/**
 * Plans the redirect bookkeeping when a published doc moves from `oldPath` to `newPath`.
 * Never creates a redirect from a path that is live (`newPath`), deletes any that exist, and
 * keeps older redirects pointing at the old URL working without chains.
 */
export function planSlugChange(
  oldPath: string,
  newPath: string,
  existing: StoredRedirect[],
): SlugChangePlan {
  const from = normalizePath(oldPath)
  const live = normalizePath(newPath)
  const plan: SlugChangePlan = { create: false, deleteIds: [], retargetIds: [], reuseId: null }
  if (from === live) return plan

  for (const redirect of existing) {
    const source = normalizePath(redirect.from)
    if (source === live) plan.deleteIds.push(redirect.id)
    else if (source === from) plan.reuseId = redirect.id
    else if (redirect.to?.type === 'custom' && redirect.to.url && normalizePath(redirect.to.url) === from) {
      plan.retargetIds.push(redirect.id)
    }
  }
  plan.create = plan.reuseId == null
  return plan
}
