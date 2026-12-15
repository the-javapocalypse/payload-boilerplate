import type { AdPageType, AdRegion, ResolvedPlacement } from './types'

const REGION_KEY: Record<ResolvedPlacement['region'], AdRegion> = {
  'after-content': 'afterContent',
  interstitial: 'interstitial',
  sidebar: 'sidebar',
  skin: 'skin',
  'sticky-footer': 'stickyFooter',
  top: 'top',
}

export const AD_REGIONS: AdRegion[] = ['top', 'sidebar', 'afterContent', 'stickyFooter', 'interstitial', 'skin']

export type PlacementsByRegion = Record<AdRegion, ResolvedPlacement[]>

const idOf = (value: unknown): string =>
  String(value && typeof value === 'object' ? (value as { id: unknown }).id : value)

/** Category rules only apply where a category is in play: posts and category archives. */
const CATEGORY_PAGES: AdPageType[] = ['post', 'category']

/**
 * Which enabled placements apply to a page, grouped by region and sorted by `order`. `categoryIds`
 * are the ids of the post's categories (or of the archive's category) including their ancestors.
 */
export function placementsFor({
  categoryIds = [],
  pageType,
  placements,
}: {
  categoryIds?: string[]
  pageType: AdPageType
  placements: ResolvedPlacement[]
}): PlacementsByRegion {
  const result: PlacementsByRegion = { afterContent: [], interstitial: [], sidebar: [], skin: [], stickyFooter: [], top: [] }
  const present = new Set(categoryIds.map(String))
  const checksCategories = CATEGORY_PAGES.includes(pageType)

  for (const placement of placements) {
    if (placement.enabled === false) continue
    if (!placement.pageTypes?.includes(pageType)) continue
    if (!placement.slotType || typeof placement.slotType !== 'object') continue
    if (checksCategories) {
      const include = (placement.categoriesInclude ?? []).map(idOf)
      const exclude = (placement.categoriesExclude ?? []).map(idOf)
      if (include.length && !include.some((id) => present.has(id))) continue
      if (exclude.some((id) => present.has(id))) continue
    }
    result[REGION_KEY[placement.region]]?.push(placement)
  }

  for (const region of AD_REGIONS) {
    result[region] = result[region]
      .map((placement, index) => ({ index, placement }))
      .sort((a, b) => (a.placement.order ?? 0) - (b.placement.order ?? 0) || a.index - b.index)
      .map((entry) => entry.placement)
  }
  return result
}
