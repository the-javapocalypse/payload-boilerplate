import type { Payload } from 'payload'

import { AD_PAGE_TYPES } from './collections/AdPlacements'

type Size = { height: number; width: number }
type SlotTypeSeed = {
  desktopSizes: Size[]
  immediate?: boolean
  minHeight?: number
  minWidth?: number
  mobileMinHeight?: number
  mobileMinWidth?: number
  mobileSizes: Size[]
  name: string
  refreshable?: boolean
  role: 'inread' | 'interstitial' | 'skin' | 'standard' | 'sticky-footer'
}

const s = (width: number, height: number): Size => ({ height, width })

/** Slot catalogue from the Esquire ME ad system spec, section 5. */
export const slotTypeSeeds: SlotTypeSeed[] = [
  { name: 'banner970x250', role: 'standard', desktopSizes: [s(970, 250)], mobileSizes: [s(320, 150)], immediate: true, minWidth: 970, minHeight: 250, mobileMinWidth: 320, mobileMinHeight: 150 },
  { name: 'banner728x90', role: 'standard', desktopSizes: [s(728, 90)], mobileSizes: [], minWidth: 728, minHeight: 90 },
  { name: 'banner320x50', role: 'sticky-footer', desktopSizes: [], mobileSizes: [s(320, 50)], immediate: true, refreshable: true, mobileMinWidth: 320, mobileMinHeight: 50 },
  { name: 'banner300x250', role: 'standard', desktopSizes: [s(300, 250)], mobileSizes: [s(300, 250)], refreshable: true, minWidth: 300, minHeight: 250, mobileMinWidth: 300, mobileMinHeight: 250 },
  { name: 'banner300x600', role: 'standard', desktopSizes: [s(300, 600)], mobileSizes: [s(300, 600)], refreshable: true, minWidth: 300, minHeight: 600, mobileMinWidth: 300, mobileMinHeight: 600 },
  { name: 'banner750x450', role: 'interstitial', desktopSizes: [s(750, 450)], mobileSizes: [s(320, 480)] },
  { name: 'banner450x450', role: 'standard', desktopSizes: [s(450, 450)], mobileSizes: [] },
  { name: 'banner2x2', role: 'skin', desktopSizes: [s(2, 2)], mobileSizes: [s(2, 2)] },
  { name: 'inread1', role: 'inread', desktopSizes: [s(700, 400), s(1, 1), s(300, 251)], mobileSizes: [s(320, 500), s(1, 1), s(300, 251)], minHeight: 250, mobileMinHeight: 250 },
  ...[2, 3, 4, 5].map((n): SlotTypeSeed => ({
    name: `inread${n}`,
    role: 'inread',
    desktopSizes: [s(300, 250 + n)],
    mobileSizes: [s(300, 250 + n)],
    minHeight: 250,
    mobileMinHeight: 250,
  })),
]

type PageType = (typeof AD_PAGE_TYPES)[number]
const ALL_PAGES: PageType[] = [...AD_PAGE_TYPES]
const NOT_PAGE = ALL_PAGES.filter((type) => type !== 'page')
/** The sidebar rail is rendered by the single and archive templates only. */
const RAIL_PAGES: PageType[] = ['post', 'category', 'tag', 'author', 'date']

type PlacementSeed = {
  enabled?: boolean
  index: string
  order: number
  pageTypes: PageType[]
  region: 'interstitial' | 'sidebar' | 'skin' | 'sticky-footer' | 'top'
  slot: string
  title: string
  wrapperStyle?: string
}

const placementSeeds: PlacementSeed[] = [
  { title: 'Billboard', slot: 'banner970x250', index: '1', region: 'top', pageTypes: ALL_PAGES, order: 1, wrapperStyle: 'margin:15px auto;text-align:center' },
  { title: 'Mobile sticky banner', slot: 'banner320x50', index: '2', region: 'sticky-footer', pageTypes: ALL_PAGES, order: 2 },
  { title: 'Interstitial', slot: 'banner750x450', index: '3', region: 'interstitial', pageTypes: NOT_PAGE, order: 3 },
  { title: 'Sidebar MPU', slot: 'banner300x250', index: '6', region: 'sidebar', pageTypes: RAIL_PAGES, order: 1 },
  { title: 'Sidebar half page', slot: 'banner300x600', index: '4', region: 'sidebar', pageTypes: RAIL_PAGES, order: 2 },
  { title: 'Skin', slot: 'banner2x2', index: '12', region: 'skin', pageTypes: [], order: 1, enabled: false },
]

/**
 * Creates a document unless one with the same unique key exists. Two instances starting on an empty
 * database at once both try to create the same seeds: the loser's duplicate-key error (E11000, which
 * Payload reports as a ValidationError for unique fields) is swallowed when the document now exists.
 */
async function createOnce(
  payload: Payload,
  collection: 'ad-placements' | 'ad-slot-types',
  where: { name: { equals: string } } | { slotIndex: { equals: string } },
  data: Record<string, unknown>,
): Promise<void> {
  const exists = async () =>
    (await payload.count({ collection, where: where as never })).totalDocs > 0
  if (await exists()) return
  try {
    await payload.create({ collection, data: data as never })
  } catch (error) {
    if (await exists()) return
    throw error
  }
}

/**
 * Ads seed. Idempotent and non-overwriting: slot types are created only when the collection is empty
 * (an admin who deleted one does not get it back), placements likewise; "empty" is decided once, up
 * front. Safe when several instances start on an empty database at once: every document is
 * find-or-create by its unique key and a duplicate-key loss is tolerated. `ad-settings` is left to its
 * defaults (ads off).
 */
export async function seedAds(payload: Payload): Promise<void> {
  const slotsEmpty = (await payload.count({ collection: 'ad-slot-types' })).totalDocs === 0
  const placementsEmpty = (await payload.count({ collection: 'ad-placements' })).totalDocs === 0

  if (slotsEmpty) {
    for (const { name, ...rest } of slotTypeSeeds) {
      await createOnce(payload, 'ad-slot-types', { name: { equals: name } }, { name, ...rest })
    }
  }
  if (!placementsEmpty) return

  const slotIds = new Map<string, string>()
  const slots = await payload.find({ collection: 'ad-slot-types', depth: 0, limit: 0, pagination: false })
  for (const doc of slots.docs) slotIds.set(doc.name, doc.id)

  for (const seed of placementSeeds) {
    const slotType = slotIds.get(seed.slot)
    if (!slotType) continue
    await createOnce(
      payload,
      'ad-placements',
      { slotIndex: { equals: seed.index } },
      {
        title: seed.title,
        enabled: seed.enabled ?? true,
        slotType,
        slotIndex: seed.index,
        region: seed.region,
        pageTypes: seed.pageTypes,
        devices: 'all',
        order: seed.order,
        wrapperStyle: seed.wrapperStyle,
      },
    )
  }
}
