import type { CollectionAfterChangeHook, CollectionAfterDeleteHook } from 'payload'
import { revalidateTag } from 'next/cache'

import { pagePathFromDoc } from './pages'
import { planSlugChange, type StoredRedirect } from './redirects'

export const REDIRECTS_TAG = 'redirects'

/** Drops the cached redirect map. Outside a Next request (tests, scripts) there is nothing to drop. */
export function revalidateRedirects(): void {
  try {
    revalidateTag(REDIRECTS_TAG, { expire: 0 })
  } catch {
    // no Next incremental cache here
  }
}

export const revalidateRedirectsAfterChange: CollectionAfterChangeHook = ({ doc }) => {
  revalidateRedirects()
  return doc
}

export const revalidateRedirectsAfterDelete: CollectionAfterDeleteHook = ({ doc }) => {
  revalidateRedirects()
  return doc
}

type Doc = { _status?: string | null; breadcrumbs?: unknown; id?: number | string; slug?: string | null } | null | undefined

function publicPath(collection: 'pages' | 'posts', doc: Doc): string | null {
  if (!doc) return null
  if (collection === 'posts') return doc.slug ? `/posts/${doc.slug}` : null
  return pagePathFromDoc(doc as Parameters<typeof pagePathFromDoc>[0])
}

/**
 * When a published post or page moves to a new URL, keep the old URL working: create (or reuse)
 * a redirect from the old path to the doc, re-point custom redirects that targeted the old path,
 * and delete redirects whose source is now live so a change back never makes a loop.
 */
export const redirectOnPathChange =
  (collection: 'pages' | 'posts'): CollectionAfterChangeHook =>
  async ({ doc, operation, previousDoc, req }) => {
    if (operation !== 'update') return doc
    if (doc?._status !== 'published' || previousDoc?._status !== 'published') return doc

    const oldPath = publicPath(collection, previousDoc)
    const newPath = publicPath(collection, doc)
    if (!oldPath || !newPath || oldPath === newPath) return doc

    const { payload } = req
    const existing = await payload.find({
      collection: 'redirects',
      depth: 0,
      limit: 0,
      overrideAccess: true,
      pagination: false,
      req,
      where: { or: [{ from: { in: [oldPath, newPath] } }, { 'to.url': { equals: oldPath } }] },
    })
    const plan = planSlugChange(oldPath, newPath, existing.docs as unknown as StoredRedirect[])
    const common = { overrideAccess: true, req } as const

    for (const id of plan.deleteIds) {
      await payload.delete({ ...common, collection: 'redirects', id })
    }
    for (const id of plan.retargetIds) {
      await payload.update({ ...common, collection: 'redirects', data: { to: { type: 'custom', url: newPath } }, id })
    }
    const reference = { reference: { relationTo: collection, value: doc.id }, type: 'reference' as const }
    if (plan.reuseId != null) {
      await payload.update({ ...common, collection: 'redirects', data: { to: reference }, id: plan.reuseId })
    } else if (plan.create) {
      await payload.create({
        ...common,
        collection: 'redirects',
        data: { from: oldPath, to: reference, type: '301' },
      })
    }
    return doc
  }
