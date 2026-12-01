import type { Payload } from 'payload'

import type { Page } from '@/payload-types'
import { pagePathFromDoc } from '@/utilities/pages'

export function firstSearchParam(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value
  if (!raw || !/^\d+$/.test(raw)) return null
  return raw
}

export async function findPageById(
  id: number | string,
  payload: Payload,
  isDraft: boolean,
): Promise<Page | undefined> {
  const pages = await payload.find({
    collection: 'pages',
    depth: 1,
    draft: isDraft,
    limit: 1,
    where: {
      and: [
        { id: { equals: Number(id) } },
        ...(isDraft ? [] : [{ _status: { equals: 'published' } }]),
      ],
    },
  })
  return pages.docs[0]
}

/**
 * Finds a page by its full nested path (e.g. `/about/team`). Slugs are unique, so the lookup is by
 * the last segment and then checked against the page's computed path. Anonymous visitors only get
 * published pages; in draft mode drafts are included, with `id` as a fallback for an unsaved page.
 */
export async function resolvePage(
  path: string,
  id: string | null,
  payload: Payload,
  isDraft: boolean,
): Promise<Page | undefined> {
  const slug = path.split('/').filter(Boolean).pop()
  if (slug) {
    const pages = await payload.find({
      collection: 'pages',
      depth: 1,
      draft: isDraft,
      limit: 1,
      where: {
        and: [
          { slug: { equals: slug } },
          ...(isDraft ? [] : [{ _status: { equals: 'published' as const } }]),
        ],
      },
    })
    const page = pages.docs[0]
    if (page && pagePathFromDoc(page) === path) return page
  }
  if (isDraft && id) return findPageById(id, payload, true)
  return undefined
}
