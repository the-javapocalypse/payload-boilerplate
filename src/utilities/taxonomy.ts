import type { CollectionSlug, FieldHook, Validate } from 'payload'

import { slugify } from './slugify'

type Id = number | string

/**
 * Walks up the parent chain from `parentId`. Returns true when `id` is reached
 * (the parent is the category itself, or one of its descendants), or when the
 * chain loops on itself.
 */
export async function createsCycle(
  id: Id | null | undefined,
  parentId: Id | null | undefined,
  getParentOf: (id: Id) => Promise<Id | null | undefined>,
): Promise<boolean> {
  if (parentId == null || parentId === '') return false
  if (id != null && String(parentId) === String(id)) return true

  const seen = new Set<string>([String(parentId)])
  let current: Id | null | undefined = await getParentOf(parentId)
  while (current != null) {
    if (id != null && String(current) === String(id)) return true
    if (seen.has(String(current))) return true
    seen.add(String(current))
    current = await getParentOf(current)
  }
  return false
}

/** Fills an empty slug from `name`, adding -2, -3... until it is unique in `collection`. */
export function fillSlugFromName(collection: CollectionSlug): FieldHook {
  return async ({ data, originalDoc, req, siblingData, value }) => {
    const incoming = typeof value === 'string' ? value.trim() : ''
    if (incoming) return value

    const stored = typeof originalDoc?.slug === 'string' ? originalDoc.slug.trim() : ''
    if (stored) return originalDoc?.slug

    const rawName = siblingData?.name ?? data?.name
    const base = slugify(typeof rawName === 'string' ? rawName : '')
    if (!base) return null

    const currentId = originalDoc?.id ?? data?.id
    for (let attempt = 1; attempt < 100; attempt += 1) {
      const candidate = attempt === 1 ? base : `${base}-${attempt}`
      const found = await req.payload.find({
        collection,
        depth: 0,
        limit: 1,
        overrideAccess: true,
        pagination: false,
        where: {
          and: [
            { slug: { equals: candidate } },
            ...(currentId == null ? [] : [{ id: { not_equals: currentId } }]),
          ],
        },
      })
      if (found.docs.length === 0) return candidate
    }
    return null
  }
}

export const validateCategoryParent: Validate = async (value, { id, req }) => {
  if (value == null || value === '') return true
  const parentId = typeof value === 'object' ? (value as { id: Id }).id : (value as Id)
  const bad = await createsCycle(id as Id | undefined, parentId, async (current) => {
    const doc = await req.payload.findByID({
      collection: 'categories',
      id: current,
      depth: 0,
      overrideAccess: true,
      select: { parent: true },
    })
    const parent = doc?.parent
    return typeof parent === 'object' && parent ? parent.id : (parent as Id | null | undefined)
  })
  return bad ? 'A category cannot be its own parent or a child of its own descendant.' : true
}

/** Comma-separated names of populated taxonomy docs; unpopulated ids are skipped. */
export function termNames(terms: unknown): string | null {
  if (!Array.isArray(terms)) return null
  const names = terms
    .map((term) => (term && typeof term === 'object' ? (term as { name?: unknown }).name : null))
    .filter((name): name is string => typeof name === 'string' && name.length > 0)
  return names.length ? names.join(', ') : null
}
