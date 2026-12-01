import type { Payload } from 'payload'
import { cache } from 'react'

import type { ReusableBlock } from '@/payload-types'

/** A synced pattern may render inside a synced pattern at most this deep (the schema already forbids nesting). */
export const MAX_REUSABLE_DEPTH = 2

export function canRenderReusable(depth: number | null | undefined): boolean {
  return (depth ?? 0) < MAX_REUSABLE_DEPTH
}

export type ReusableResult =
  | { layout: NonNullable<ReusableBlock['layout']>; status: 'ok'; title: string }
  | { status: 'missing' }

/**
 * Loads the pattern a `reusableBlock` points at. Anonymous visitors only get published patterns;
 * in draft mode the latest draft is used. Deleted, trashed or unpublished patterns come back as
 * `missing` so the page keeps rendering.
 */
export async function loadReusablePattern(
  payload: Payload,
  pattern: number | ReusableBlock | null | undefined,
  { draft }: { draft: boolean },
): Promise<ReusableResult> {
  const id = typeof pattern === 'object' && pattern ? pattern.id : pattern
  if (id === null || id === undefined) return { status: 'missing' }
  return loadPatternById(payload, id, draft)
}

/** Memoised per request by pattern id and draft flag, so a pattern used several times is read once. */
const loadPatternById = cache(async (payload: Payload, id: number, draft: boolean): Promise<ReusableResult> => {
  try {
    const doc = await payload.findByID({
      collection: 'reusable-blocks',
      depth: 2,
      draft,
      id,
      overrideAccess: true,
    })
    if (!draft && doc._status !== 'published') return { status: 'missing' }
    return { layout: doc.layout ?? [], status: 'ok', title: doc.title }
  } catch {
    return { status: 'missing' }
  }
})
