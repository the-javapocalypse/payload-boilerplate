import type { ArticleMeta } from './events'
import type { TermRef } from './types'

type Term = { name?: unknown; slug?: unknown } | number | null | undefined

function terms(value: unknown): TermRef[] {
  if (!Array.isArray(value)) return []
  return (value as Term[])
    .filter((t): t is { name?: unknown; slug?: unknown } => Boolean(t) && typeof t === 'object')
    .filter((t) => typeof t.slug === 'string' && t.slug)
    .map((t) => ({ name: typeof t.name === 'string' && t.name ? t.name : String(t.slug), slug: String(t.slug) }))
}

/** Public article metadata for the tracker, from a post rendered on the page. No personal data. */
export function articleMeta(
  post: { categories?: unknown; id: number | string; publishedAt?: string | null; slug?: string | null; tags?: unknown; title?: string | null },
  extra: { author?: string | null; readingTime?: string | null } = {},
): ArticleMeta {
  const meta: ArticleMeta = {
    categories: terms(post.categories),
    id: String(post.id),
    slug: post.slug || String(post.id),
    tags: terms(post.tags),
    title: post.title || 'Untitled',
  }
  if (extra.author) meta.author = extra.author
  if (post.publishedAt) meta.publishedAt = post.publishedAt
  const minutes = Number.parseInt(extra.readingTime ?? '', 10)
  if (Number.isFinite(minutes)) meta.readingMinutes = minutes
  return meta
}
