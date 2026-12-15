import type { Payload } from 'payload'

import type { ContentRef, TermRef } from './types'

/** An article as the CMS knows it now. */
export interface ContentRecord {
  id: string
  slug: string
  title: string
  categories: TermRef[]
  tags: TermRef[]
  publishedAt: string | null
}

/**
 * Where analytics looks up current content (titles, URLs, taxonomy). Providers only deal in ids; the
 * service resolves them here, and the demo provider builds its sample data from it.
 */
export interface ContentDirectory {
  listArticles(): Promise<ContentRecord[]>
  /** Custom ad creatives (names for reports; sample data for the demo provider). Optional for test doubles. */
  listCreatives?(): Promise<CreativeRecord[]>
}

/** A custom ad creative as the CMS knows it now. */
export interface CreativeRecord {
  id: string
  name: string
  enabled: boolean
  mediaType: 'image' | 'video'
  /** Names of the slot types it is made for. */
  slotTypes: string[]
}

export const ADMIN_CREATIVES_PATH = '/admin/collections/ad-creatives'

export const MAX_DIRECTORY_CREATIVES = 500

export const ADMIN_POSTS_PATH = '/admin/collections/posts'

export function adminUrlFor(id: string): string {
  return `${ADMIN_POSTS_PATH}/${encodeURIComponent(id)}`
}

export function publicUrlFor(slug: string): string {
  return `/posts/${encodeURIComponent(slug)}`
}

function termList(value: unknown): TermRef[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((entry): entry is { name?: unknown; slug?: unknown; title?: unknown } => Boolean(entry) && typeof entry === 'object')
    .map((entry) => {
      const slug = typeof entry.slug === 'string' ? entry.slug : ''
      const name = typeof entry.name === 'string' ? entry.name : typeof entry.title === 'string' ? entry.title : slug
      return { name, slug }
    })
    .filter((term) => term.slug)
}

export const MAX_DIRECTORY_ARTICLES = 1000

/**
 * Payload-backed directory: published, non-private posts. Loaded once per instance (one instance per
 * request), so many widgets share a single query.
 */
export function payloadContentDirectory(payload: Pick<Payload, 'find'>): ContentDirectory {
  let loaded: Promise<ContentRecord[]> | null = null
  let creatives: Promise<CreativeRecord[]> | null = null
  return {
    listCreatives() {
      creatives ??= payload
        .find({
          collection: 'ad-creatives',
          depth: 1,
          limit: MAX_DIRECTORY_CREATIVES,
          pagination: false,
          select: { enabled: true, media: true, name: true, slotTypes: true },
          sort: 'name',
        })
        .then((result) =>
          result.docs.map((doc): CreativeRecord => {
            const media = doc.media && typeof doc.media === 'object' ? doc.media : null
            return {
              enabled: doc.enabled !== false,
              id: String(doc.id),
              mediaType: typeof media?.mimeType === 'string' && media.mimeType.startsWith('video/') ? 'video' : 'image',
              name: typeof doc.name === 'string' && doc.name ? doc.name : 'Untitled',
              slotTypes: (doc.slotTypes ?? []).flatMap((t) => (t && typeof t === 'object' && typeof t.name === 'string' ? [t.name] : [])),
            }
          }),
        )
        .catch(() => {
          creatives = null
          return []
        })
      return creatives
    },
    listArticles() {
      loaded ??= payload
        .find({
          collection: 'posts',
          depth: 1,
          limit: MAX_DIRECTORY_ARTICLES,
          pagination: false,
          select: { categories: true, publishedAt: true, slug: true, tags: true, title: true },
          sort: '-publishedAt',
          where: { _status: { equals: 'published' } },
        })
        .then((result) =>
          result.docs.map((doc) => ({
            categories: termList(doc.categories),
            id: String(doc.id),
            publishedAt: typeof doc.publishedAt === 'string' ? doc.publishedAt : null,
            slug: typeof doc.slug === 'string' ? doc.slug : String(doc.id),
            tags: termList(doc.tags),
            title: typeof doc.title === 'string' && doc.title ? doc.title : 'Untitled',
          })),
        )
        .catch(() => {
          loaded = null
          return []
        })
      return loaded
    },
  }
}

/** Adds current title and URLs to a content ref. Unknown ids (deleted or unpublished posts) keep the provider's title and get no links. */
export function enrichRef(ref: ContentRef, byId: Map<string, ContentRecord>): ContentRef {
  const record = byId.get(ref.id)
  if (!record) return ref
  return { ...ref, adminUrl: adminUrlFor(record.id), publicUrl: publicUrlFor(record.slug), slug: record.slug, title: record.title }
}

export function adminCreativeUrl(id: string): string {
  return `${ADMIN_CREATIVES_PATH}/${encodeURIComponent(id)}`
}
