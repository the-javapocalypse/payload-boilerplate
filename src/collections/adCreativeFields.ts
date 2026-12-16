import type {
  Field,
  FilterOptions,
  PayloadRequest,
  RadioFieldValidation,
  RelationshipFieldManyValidation,
  Where,
} from 'payload'

import { serialLookup } from '../utilities/serialLookup'

/**
 * Shared fields and checks for "Google or custom" ad positions (ad placements, the Ad slot block and the
 * in-article / interstitial settings). Every `source` defaults to `google`, so documents that predate
 * custom ads keep behaving exactly as before.
 */

export type AdCreativeKind = 'placement' | 'block' | 'inread' | 'interstitial'

export const AD_SOURCES = ['google', 'custom'] as const

type Loose = Record<string, unknown> | undefined

/** Id of a relationship value that may be an id string/number or a populated document. */
export function relationId(value: unknown): string | null {
  if (value == null || value === '') return null
  if (typeof value === 'object') {
    const id = (value as { id?: unknown }).id
    return id == null ? null : String(id)
  }
  return String(value)
}

/**
 * Slot type ids a position accepts. `placement` and `block` use the slot type chosen on that document;
 * `inread` accepts every slot type named inread* (or with role inread); `interstitial` every one with role
 * interstitial.
 */
export async function allowedSlotTypeIds(
  kind: AdCreativeKind,
  siblingData: Loose,
  req: PayloadRequest,
): Promise<string[]> {
  if (kind === 'placement' || kind === 'block') {
    const id = relationId(siblingData?.slotType)
    return id ? [id] : []
  }
  const where: Where =
    kind === 'inread'
      ? { or: [{ name: { like: 'inread' } }, { role: { equals: 'inread' } }] }
      : { role: { equals: 'interstitial' } }
  const found = await serialLookup(req, () =>
    req.payload.find({
      collection: 'ad-slot-types',
      depth: 0,
      limit: 0,
      pagination: false,
      req,
      where,
    }),
  )
  const docs = kind === 'inread' ? found.docs.filter((doc) => doc.role === 'inread' || doc.name.startsWith('inread')) : found.docs
  return docs.map((doc) => String(doc.id))
}

/**
 * Fit check shared by every place that picks custom ads: each id must exist and be made for one of the
 * `allowed` slot types. Returns the editor-facing problem, or `null` when everything fits.
 */
export async function creativesFitProblem(ids: string[], allowed: string[], req: PayloadRequest): Promise<string | null> {
  const found = await serialLookup(req, () =>
    req.payload.find({
      collection: 'ad-creatives',
      depth: 0,
      limit: 0,
      pagination: false,
      req,
      where: { id: { in: ids } },
    }),
  )
  const byId = new Map(found.docs.map((doc) => [String(doc.id), doc]))
  for (const id of ids) {
    const creative = byId.get(id)
    if (!creative) return `Custom ad ${id} does not exist.`
    const fits = (creative.slotTypes ?? []).some((slotType) => allowed.includes(relationId(slotType) ?? ''))
    if (!fits) return `"${creative.name}" is not made for this position's ad format.`
  }
  return null
}

/** Ordered ids of a relationship value (ids or documents). */
export const creativeIds = (value: unknown): string[] =>
  (Array.isArray(value) ? value : value == null ? [] : [value]).map(relationId).filter((id): id is string => Boolean(id))

/**
 * `true` when the incoming creatives are the ones already stored (`previousValue`). Fit is only enforced
 * when the choice changes: later changes to formats or placements must never block saving a document
 * (an author cannot fix them), and rendering already drops ads that no longer fit.
 */
export const creativesUnchanged = (value: unknown, previousValue: unknown): boolean => {
  const next = creativeIds(value)
  const before = creativeIds(previousValue)
  return next.length === before.length && next.every((id, index) => id === before[index])
}

/** Slot type ids of the enabled ad placements in a region (`top`, `sidebar`, `after-content`, `sticky-footer`, ...). */
export async function placementSlotTypeIds(region: string, req: PayloadRequest): Promise<string[]> {
  const found = await serialLookup(req, () =>
    req.payload.find({
      collection: 'ad-placements',
      depth: 0,
      limit: 0,
      pagination: false,
      req,
      where: { and: [{ region: { equals: region } }, { enabled: { not_equals: false } }] },
    }),
  )
  return [...new Set(found.docs.map((doc) => relationId(doc.slotType)).filter((id): id is string => Boolean(id)))]
}

/** Admin picker: only creatives whose `slotTypes` contain one of the position's slot types. */
export const creativesFilter =
  (kind: AdCreativeKind): FilterOptions =>
  async ({ req, siblingData }) => {
    const ids = await allowedSlotTypeIds(kind, siblingData as Loose, req)
    if (!ids.length) return false
    return { slotTypes: { in: ids } }
  }

const SOURCE_DESCRIPTION = 'Google serves this position from Ad Manager. Custom shows your own uploaded images or videos (Ads > Custom ads).'

export function sourceField(validate?: RadioFieldValidation): Field {
  return {
    name: 'source',
    label: 'Ad source',
    type: 'radio',
    defaultValue: 'google',
    options: [
      { label: 'Google Ad Manager', value: 'google' },
      { label: 'Custom ads', value: 'custom' },
    ],
    admin: { description: SOURCE_DESCRIPTION, layout: 'horizontal' },
    ...(validate ? { validate } : {}),
  }
}

/** Custom ads chosen for a position. Shown and required only when the source is custom. */
export function creativesField(kind: AdCreativeKind): Field {
  const validate: RelationshipFieldManyValidation = async (value, { collectionSlug, id, previousValue, req, siblingData }) => {
    if ((siblingData as Loose)?.source !== 'custom') return true
    const ids = creativeIds(value)
    if (!ids.length) return 'Choose at least one custom ad.'
    const allowed = await allowedSlotTypeIds(kind, siblingData as Loose, req)
    const problem = allowed.length
      ? await creativesFitProblem(ids, allowed, req)
      : 'Choose the slot type first, then pick custom ads that fit it.'
    if (!problem) return true
    // Stale data (formats or placements changed after the ads were chosen) must not block a save.
    if (!creativesUnchanged(value, previousValue)) return problem
    if (kind === 'placement' && collectionSlug === 'ad-placements' && id != null) {
      // The ads are the same, but moving the placement to another slot type is a change to check.
      const stored = await serialLookup(req, () => req.payload.findByID({ collection: 'ad-placements', depth: 0, id, req })).catch(() => null)
      if (stored && relationId(stored.slotType) !== relationId((siblingData as Loose)?.slotType)) return problem
    } else if (kind === 'inread' || kind === 'interstitial') {
      const stored = await serialLookup(req, () => req.payload.findGlobal({ slug: 'ad-settings', depth: 0, req })).catch(() => null)
      if (stored?.[kind]?.source !== 'custom') return problem
    }
    return true
  }
  return {
    name: 'creatives',
    label: 'Custom ads',
    type: 'relationship',
    relationTo: 'ad-creatives',
    hasMany: true,
    admin: {
      condition: (_data, siblingData) => siblingData?.source === 'custom',
      description: 'One of these is picked per page view by weight, among those live at that moment. Only ads made for this format are listed.',
    },
    filterOptions: creativesFilter(kind),
    validate,
  }
}
