import type { CollectionSlug, FieldHook, PayloadRequest, Where } from 'payload'

import { slugify } from './slugify'

/** Top-level slugs that would collide with existing (or planned) routes. */
export const RESERVED_PAGE_SLUGS = [
  'posts',
  'admin',
  'api',
  'next',
  'category',
  'tag',
  'author',
  'search',
  'page',
  'feed.xml',
  'sitemap.xml',
  'robots.txt',
] as const

export function isReservedPageSlug(slug: string | null | undefined): boolean {
  const normalised = (slug ?? '').trim().toLowerCase()
  return (RESERVED_PAGE_SLUGS as readonly string[]).includes(normalised)
}

/**
 * Validation message for a page slug, or null when fine. Reserved slugs are only a problem at the
 * top level (a child page lives under its parent's path, so `/about/posts` does not collide).
 */
export function pageSlugProblem(
  slug: string | null | undefined,
  hasParent: boolean,
): string | null {
  const value = (slug ?? '').trim()
  if (!value) return null
  if (/[\s/\\?#]/.test(value)) return 'The slug cannot contain spaces, slashes, "?" or "#".'
  if (!hasParent && isReservedPageSlug(value)) {
    return `"${value}" is reserved because the site already uses that path. Pick another slug.`
  }
  return null
}

/** Joins slugs into a full path, e.g. ['about', 'team'] -> '/about/team'. */
export function buildPagePath(slugs: Array<string | null | undefined>): string {
  const parts = slugs.map((slug) => (slug ?? '').trim()).filter(Boolean)
  return `/${parts.join('/')}`
}

type PathDoc =
  | {
      breadcrumbs?: Array<{ url?: string | null } | null> | null
      slug?: string | null
    }
  | null
  | undefined

/** Full path of a page: the last nested-docs breadcrumb URL, else `/<slug>`, else null. */
export function pagePathFromDoc(doc: PathDoc): string | null {
  const crumbs = doc?.breadcrumbs
  const last = Array.isArray(crumbs) ? crumbs[crumbs.length - 1] : null
  if (typeof last?.url === 'string' && last.url.startsWith('/')) return last.url
  const slug = typeof doc?.slug === 'string' ? doc.slug.trim() : ''
  return slug ? `/${slug}` : null
}

/** URL segments (['about', 'team']) -> '/about/team', decoding each segment. */
export function pathFromSegments(segments: string[] | undefined): string {
  return buildPagePath(
    (segments ?? []).map((segment) => {
      try {
        return decodeURIComponent(segment)
      } catch {
        return segment
      }
    }),
  )
}

async function pageSlugTaken(
  req: PayloadRequest,
  collection: CollectionSlug,
  slug: string,
  currentId: number | string | undefined,
): Promise<boolean> {
  const where: Where = {
    and: [
      { slug: { equals: slug } },
      ...(currentId == null ? [] : [{ id: { not_equals: currentId } }]),
    ],
  }
  const query = { collection, depth: 0, limit: 1, overrideAccess: true, trash: true, where }
  const [published, drafts] = await Promise.all([
    req.payload.find(query),
    req.payload.find({ ...query, draft: true }),
  ])
  return published.docs.length > 0 || drafts.docs.length > 0
}

/** Fills an empty slug from `title` (only when empty), adding -2, -3... until unique. */
export function fillSlugFromTitle(collection: CollectionSlug): FieldHook {
  return async ({ data, originalDoc, req, siblingData, value }) => {
    const incoming = typeof value === 'string' ? value.trim() : ''
    if (incoming) return value

    const stored = typeof originalDoc?.slug === 'string' ? originalDoc.slug.trim() : ''
    if (stored) return originalDoc?.slug

    const rawTitle = siblingData?.title ?? data?.title
    const base = slugify(typeof rawTitle === 'string' ? rawTitle : '')
    if (!base) return null

    const hasParent = Boolean(siblingData?.parent ?? data?.parent)
    const currentId = originalDoc?.id ?? data?.id

    for (let attempt = 1; attempt < 100; attempt += 1) {
      const candidate = attempt === 1 ? base : `${base}-${attempt}`
      if (pageSlugProblem(candidate, hasParent)) continue
      if (!(await pageSlugTaken(req, collection, candidate, currentId))) return candidate
    }
    return null
  }
}

/** Id of a relationship value that may be populated, or null. */
export function pageIdOf(
  value: number | string | { id: number | string } | null | undefined,
): number | string | null {
  if (value == null) return null
  return typeof value === 'object' ? value.id : value
}
