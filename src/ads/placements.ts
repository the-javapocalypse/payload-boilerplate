import { buildPool } from './pool'
import type { AdOverrides, AdPageType, AdRegion, AdsData, ResolvedPlacement } from './types'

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

/**
 * Applies a post's or page's per-position overrides to its grouped placements (after `placementsFor`).
 * `off` drops the region. `custom` means only the chosen ads: each placement keeps the chosen ads that fit
 * its slot type and shows them as a custom ad, whatever its own source; a placement with no fitting (live,
 * showable) chosen ad is dropped. The skin has no override. `mode: 'off'` is handled by the caller.
 */
export function applyPlacementOverrides(
  grouped: PlacementsByRegion,
  overrides: AdOverrides | null | undefined,
  data: Pick<AdsData, 'creatives'>,
): PlacementsByRegion {
  if (!overrides) return grouped
  const result: PlacementsByRegion = { ...grouped }
  for (const region of AD_REGIONS) {
    if (region === 'skin') continue
    const position = overrides[region]
    if (!position || !position.mode || position.mode === 'default') continue
    if (position.mode === 'off') {
      result[region] = []
      continue
    }
    const chosen = (Array.isArray(position.creatives) ? position.creatives : []).map(idOf)
    result[region] = grouped[region].flatMap((placement) => {
      const fitting = chosen.filter((id) => buildPool([id], data, [String(placement.slotType.id)]).length > 0)
      return fitting.length ? [{ ...placement, creatives: fitting, source: 'custom' as const }] : []
    })
  }
  return result
}
