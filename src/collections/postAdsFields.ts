import type {
  CollectionBeforeChangeHook,
  CollectionConfig,
  Field,
  FilterOptions,
  PayloadRequest,
  Plugin,
  RelationshipFieldManyValidation,
} from 'payload'

import { isAdminOrEditorField, isAdminOrEditorUser } from '../access'
import {
  allowedSlotTypeIds,
  creativeIds,
  creativesFitProblem,
  creativesUnchanged,
  placementSlotTypeIds,
} from './adCreativeFields'

/**
 * Per post / page ad settings: the `adOverrides` group (see docs/ads.md, "Ads on a single post or page").
 * Everything defaults to "Site default", so documents that predate it keep behaving exactly as before.
 */

export type AdOverridePosition = 'afterContent' | 'inread' | 'interstitial' | 'sidebar' | 'stickyFooter' | 'top'

type PositionConfig = {
  label: string
  name: AdOverridePosition
  /** `ad-placements.region` whose slot types the position accepts (not used by in-article). */
  region?: string
}

const POSITIONS: PositionConfig[] = [
  { label: 'Billboard (top)', name: 'top', region: 'top' },
  { label: 'Sidebar', name: 'sidebar', region: 'sidebar' },
  { label: 'After content', name: 'afterContent', region: 'after-content' },
  { label: 'Sticky mobile footer', name: 'stickyFooter', region: 'sticky-footer' },
  { label: 'Interstitial', name: 'interstitial', region: 'interstitial' },
  { label: 'In-article', name: 'inread' },
]

type Loose = Record<string, unknown> | undefined

/** Slot type ids a position accepts: the slot types of its enabled placements; in-article and interstitial by role. */
export async function overrideSlotTypeIds(position: AdOverridePosition, req: PayloadRequest): Promise<string[]> {
  if (position === 'inread') return allowedSlotTypeIds('inread', undefined, req)
  if (position === 'interstitial') return allowedSlotTypeIds('interstitial', undefined, req)
  const region = POSITIONS.find((entry) => entry.name === position)?.region
  return region ? placementSlotTypeIds(region, req) : []
}

const overrideFilter =
  (position: AdOverridePosition): FilterOptions =>
  async ({ req }) => {
    const ids = await overrideSlotTypeIds(position, req)
    if (!ids.length) return false
    return { slotTypes: { in: ids } }
  }

function creativesFor(position: AdOverridePosition): Field {
  const validate: RelationshipFieldManyValidation = async (value, { collectionSlug, id, previousValue, req, siblingData }) => {
    if ((siblingData as Loose)?.mode !== 'custom') return true
    const ids = creativeIds(value)
    if (!ids.length) return 'Choose at least one custom ad.'
    const allowed = await overrideSlotTypeIds(position, req)
    const problem = allowed.length
      ? await creativesFitProblem(ids, allowed, req)
      : 'No ad placement uses this position, so there is no ad format to fit. Choose Site default or Off.'
    if (!problem) return true
    // Stale data (an admin changed placements or ad formats later) must not block saving the document:
    // authors cannot edit this group and editors may be saving something else.
    if (!creativesUnchanged(value, previousValue)) return problem
    if ((collectionSlug === 'posts' || collectionSlug === 'pages') && id != null) {
      // Same ads, but the position was switched to "Custom ads" now: check it.
      const stored = await req.payload
        .findByID({ collection: collectionSlug, depth: 0, draft: true, id, req })
        .catch(() => null)
      const storedMode = (stored?.adOverrides as Record<string, { mode?: string } | undefined> | undefined)?.[position]?.mode
      if (storedMode !== 'custom') return problem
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
      condition: (_data, siblingData) => siblingData?.mode === 'custom',
      description:
        'Only these ads are shown in this position, replacing Google and custom ads alike. Sizes without a fitting ad stay empty. Only ads made for this position are listed.',
    },
    filterOptions: overrideFilter(position),
    validate,
  }
}

function positionGroup({ label, name }: PositionConfig): Field {
  return {
    name,
    label,
    type: 'group',
    admin: {
      condition: (_data, siblingData) => siblingData?.mode !== 'off',
    },
    fields: [
      {
        name: 'mode',
        label,
        type: 'select',
        defaultValue: 'default',
        options: [
          { label: 'Site default', value: 'default' },
          { label: 'Off', value: 'off' },
          { label: 'Custom ads', value: 'custom' },
        ],
      },
      creativesFor(name),
    ],
  }
}

/**
 * The `adOverrides` group. Only admins and editors can change it; for everyone else it is read-only, and
 * saving other fields leaves it untouched. `inread` is for posts only (pages have no in-article ads).
 */
export function postAdsFields({ inread }: { inread: boolean }): Field[] {
  return [
    {
      name: 'adOverrides',
      label: 'Ads on this page',
      type: 'group',
      access: { create: isAdminOrEditorField, update: isAdminOrEditorField },
      admin: {
        description:
          'Per position, keep the site default, switch it off, or show only chosen custom ads. Ad slot blocks in the body are controlled by the blocks themselves; only "No ads" removes them.',
      },
      fields: [
        {
          name: 'mode',
          label: 'Ads on this page',
          type: 'radio',
          defaultValue: 'default',
          options: [
            { label: 'Site default', value: 'default' },
            { label: 'No ads', value: 'off' },
          ],
          admin: { layout: 'horizontal' },
        },
        ...POSITIONS.filter((position) => inread || position.name !== 'inread').map(positionGroup),
      ],
    },
  ]
}

/**
 * Users who cannot write `adOverrides` must never change it, by any route: a plain save, an autosave or a
 * version restore (Payload strips the group without field access and would then apply the defaults). The
 * stored value of the current document is kept exactly. A create keeps the defaults.
 */
export const keepAdOverrides: CollectionBeforeChangeHook = ({ data, originalDoc, req }) => {
  // No user means a server-side call (seed, scripts), trusted like an admin.
  if (!originalDoc || !req.user || isAdminOrEditorUser(req.user)) return data
  return { ...data, adOverrides: originalDoc.adOverrides }
}

/**
 * Adds an "Ads" tab (after Content and SEO) to the given collections. The SEO plugin's `tabbedUI` turns a
 * collection's fields into a `tabs` field; this must run after it. If the first field is not a `tabs`
 * field, the group is appended instead (it then shows below the other fields).
 */
export const adsTabPlugin =
  (slugs: Array<'pages' | 'posts'>): Plugin =>
  (config) => ({
    ...config,
    collections: config.collections?.map((collection): CollectionConfig => {
      if (!slugs.includes(collection.slug as 'pages' | 'posts')) return collection
      const fields = postAdsFields({ inread: collection.slug === 'posts' })
      const hooked: CollectionConfig = {
        ...collection,
        hooks: { ...collection.hooks, beforeChange: [...(collection.hooks?.beforeChange ?? []), keepAdOverrides] },
      }
      const first = collection.fields[0]
      if (first?.type === 'tabs') {
        return {
          ...hooked,
          fields: [{ ...first, tabs: [...first.tabs, { fields, label: 'Ads' }] }, ...collection.fields.slice(1)],
        }
      }
      return { ...hooked, fields: [...collection.fields, ...fields] }
    }),
  })
