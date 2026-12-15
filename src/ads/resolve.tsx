import { draftMode } from 'next/headers'
import { getPayload, type Payload } from 'payload'
import React from 'react'

import config from '@/payload.config'
import type { AdSlotType } from '@/payload-types'

import { AdSlot } from './AdSlot'
import { CustomAdSlot } from './CustomAdSlot'
import { AdPage } from './client/AdPage'
import { toClientConfig } from './config'
import { loadAds } from './data'
import { inreadOptions, injectInread, type InreadBlock } from './inread'
import { buildPool, inreadTypeIds, sizesFor } from './pool'
import { applyPlacementOverrides, placementsFor } from './placements'
import { buildTargeting, type AdCategory } from './targeting'
import type { AdOverrides, AdPageType, AdRegion, AdsClientConfig, AdsData, BlockCustomAd, ResolvedPlacement, Targeting } from './types'

export type PageAds = {
  config: AdsClientConfig
  data: AdsData
  isDraft: boolean
  pageType: AdPageType
  path: string
  regions: Record<AdRegion, React.ReactNode | null>
  targeting: Targeting
}

type CategoryRef = string | { id?: unknown; parent?: unknown; slug?: unknown } | null | undefined

const MAX_DEPTH = 8

/** Resolves category references (ids or docs) to slug, id and ancestor slugs (root first). */
export async function resolveAdCategories(
  payload: Payload,
  refs: CategoryRef[] | CategoryRef,
): Promise<{ categories: AdCategory[]; ids: string[] }> {
  const list = (Array.isArray(refs) ? refs : [refs]).filter(Boolean) as Exclude<CategoryRef, null | undefined>[]
  const docs = new Map<string, { id: string; parent: unknown; slug: string }>()
  const load = async (ref: Exclude<CategoryRef, null | undefined>) => {
    const id = String(typeof ref === 'object' ? ref.id : ref)
    const known = docs.get(id)
    if (known) return known
    type Doc = { id: unknown; parent?: unknown; slug?: unknown }
    let doc: Doc | null = typeof ref === 'object' && ref.slug ? (ref as Doc) : null
    if (!doc) {
      try {
        doc = (await payload.findByID({ collection: 'categories', depth: 0, id, overrideAccess: true })) as Doc
      } catch {
        doc = null
      }
    }
    if (!doc || typeof doc.slug !== 'string') return null
    const entry = { id: String(doc.id), parent: doc.parent, slug: doc.slug }
    docs.set(id, entry)
    return entry
  }

  const categories: AdCategory[] = []
  const ids = new Set<string>()
  for (const ref of list) {
    const doc = await load(ref)
    if (!doc) continue
    ids.add(doc.id)
    const parentSlugs: string[] = []
    const seen = new Set([doc.id])
    let parent = doc.parent as CategoryRef
    for (let depth = 0; parent && depth < MAX_DEPTH; depth += 1) {
      const next = await load(parent)
      if (!next || seen.has(next.id)) break
      seen.add(next.id)
      ids.add(next.id)
      parentSlugs.unshift(next.slug)
      parent = next.parent as CategoryRef
    }
    categories.push({ id: doc.id, parentSlugs, slug: doc.slug })
  }
  return { categories, ids: [...ids] }
}

const REGION_EVENT: Record<AdRegion, 'afterContent' | 'interstitial' | 'sidebar' | 'stickyFooter' | 'top' | null> = {
  afterContent: 'afterContent',
  interstitial: 'interstitial',
  sidebar: 'sidebar',
  skin: null,
  stickyFooter: 'stickyFooter',
  top: 'top',
}

const REGION_OF: Record<ResolvedPlacement['region'], AdRegion> = {
  'after-content': 'afterContent',
  interstitial: 'interstitial',
  sidebar: 'sidebar',
  skin: 'skin',
  'sticky-footer': 'stickyFooter',
  top: 'top',
}

/**
 * One placement as an element, or null. A custom placement shows its pool (never in the skin). The
 * interstitial is custom when the placement says so or, for a Google placement, when the
 * interstitial setting does. Google placements need a GPT path.
 */
function slotElement(placement: ResolvedPlacement, ads: { data: AdsData; isDraft: boolean; config: AdsClientConfig }) {
  const region = REGION_OF[placement.region]
  const eventRegion = REGION_EVENT[region]
  const settings = ads.data.settings.interstitial
  let pool: ReturnType<typeof buildPool> | null = null
  if (eventRegion && placement.source === 'custom') {
    pool = buildPool(placement.creatives, ads.data, [String(placement.slotType.id)])
  } else if (region === 'interstitial' && settings?.source === 'custom') {
    pool = buildPool(settings.creatives, ads.data, [String(placement.slotType.id)])
  }
  if (pool && eventRegion) {
    return (
      <CustomAdSlot
        context={{
          immediate: false,
          placementKey: region === 'interstitial' ? 'interstitial' : String(placement.id),
          region: eventRegion,
          sizes: sizesFor(placement.slotType),
        }}
        device={placement.devices}
        index={placement.slotIndex}
        interstitial={region === 'interstitial' ? ads.config.interstitial : undefined}
        isDraft={ads.isDraft}
        key={placement.id}
        pool={pool}
        style={placement.wrapperStyle}
        type={placement.slotType}
      />
    )
  }
  if (!ads.data.googleEnabled) return null
  return (
    <AdSlot
      device={placement.devices}
      index={placement.slotIndex}
      key={placement.id}
      style={placement.wrapperStyle}
      type={placement.slotType}
    />
  )
}

/**
 * Everything a route needs for ads: page targeting plus the rendered regions. `null` when ads are off
 * (disabled): the route then renders exactly what it did before ads existed.
 */
export async function resolvePageAds({
  categories,
  doc,
  overrides,
  pageType,
  path,
}: {
  /** The post's categories, or the category of a category archive. */
  categories?: CategoryRef[] | CategoryRef
  /** The document being shown (post, page); its id becomes `artid`. */
  doc?: { id?: unknown } | null
  /** The document's `adOverrides`: "No ads" or per-position off / custom (see `applyPlacementOverrides`). */
  overrides?: AdOverrides | null
  pageType: AdPageType
  path: string
}): Promise<PageAds | null> {
  // "No ads" on this document: same as ads being off (no regions, no AdPage, body Ad slot blocks dropped).
  if (overrides?.mode === 'off') return null
  const data = await loadAds()
  if (!data) return null
  const payload = await getPayload({ config })
  const { isEnabled: isDraft } = await draftMode()
  const resolved = categories ? await resolveAdCategories(payload, categories) : { categories: [], ids: [] }
  const grouped = applyPlacementOverrides(
    placementsFor({ categoryIds: resolved.ids, pageType, placements: data.placements }),
    overrides,
    data,
  )
  const clientConfig = toClientConfig(data.settings, data.slotTypes)
  const slotElements = (placements: ResolvedPlacement[]) =>
    placements.map((placement) => slotElement(placement, { config: clientConfig, data, isDraft }))
  const region = (key: AdRegion, className: string) => {
    const elements = slotElements(grouped[key]).filter(Boolean)
    return elements.length ? <div className={`ads-region ${className}`}>{elements}</div> : null
  }
  const sidebar = slotElements(grouped.sidebar).filter(Boolean)
  const skin = slotElements(grouped.skin).filter(Boolean)

  return {
    config: clientConfig,
    data,
    isDraft,
    pageType,
    path,
    regions: {
      afterContent: region('afterContent', 'ads-region-after-content'),
      interstitial: region('interstitial', 'ads-region-interstitial'),
      sidebar: sidebar.length ? <>{sidebar}</> : null,
      skin: skin.length ? (
        <div aria-hidden="true" className="ads-skin">
          {skin}
        </div>
      ) : null,
      stickyFooter: region('stickyFooter', 'ads-region-sticky-footer'),
      top: region('top', 'ads-region-top'),
    },
    targeting: buildTargeting({
      categories: resolved.categories,
      docId: doc?.id == null ? null : String(doc.id),
      pageType,
      path,
    }),
  }
}

/** The `ads` template prop for a page (nothing when ads are off). */
export function adsProp(ads: PageAds | null): { ads?: { sidebar: React.ReactNode | null } } {
  return ads ? { ads: { sidebar: ads.regions.sidebar } } : {}
}

/**
 * Renders a page's template with its ad regions: top before it, after-content and the fixed regions
 * after it, plus the client `AdPage` (only with a GPT path, never in draft mode: editors see dashed
 * placeholders only).
 */
export function AdsAround({ ads, children }: { ads: PageAds | null; children: React.ReactNode }) {
  if (!ads) return <>{children}</>
  const { regions } = ads
  return (
    <>
      {regions.top}
      {children}
      {regions.afterContent}
      {regions.stickyFooter}
      {regions.interstitial}
      {regions.skin}
      {ads.isDraft || !ads.data.googleEnabled ? null : (
        <AdPage config={ads.config} key={ads.path} pageType={ads.pageType} targeting={ads.targeting} />
      )}
    </>
  )
}

type BodyDoc = { adOverrides?: AdOverrides | null; content?: unknown; layout?: InreadBlock[] | null }

const isGoogleBlock = (block: InreadBlock) => block.blockType === 'adSlot' && block.source !== 'custom'
const isCustomBlock = (block: InreadBlock) => block.blockType === 'adSlot' && block.source === 'custom'
const INREAD_ID = /^inread-(\d+)$/

/** Attaches the serialized pool (`adCustom`) to every custom Ad slot block so the renderer needs no data access. */
function attachPools(blocks: InreadBlock[], ads: PageAds): InreadBlock[] {
  return blocks.map((block) => {
    if (!isCustomBlock(block)) return block
    const type = block.slotType as AdSlotType | string | null | undefined
    if (!type || typeof type !== 'object') return block
    const inread = INREAD_ID.exec(String(block.id ?? ''))
    const pool = buildPool(block.creatives, ads.data, inread ? inreadTypeIds(ads.data.slotTypes) : [String(type.id)])
    const adCustom: BlockCustomAd = {
      context: {
        group: inread ? 'inread' : undefined,
        immediate: type.immediate === true,
        placementKey: inread ? `inread:${inread[1]}` : `block:${block.id ?? block.slotIndex ?? ''}`,
        region: inread ? 'inread' : 'block',
        sizes: sizesFor(type),
      },
      draft: ads.isDraft,
      pool,
    }
    return { ...block, adCustom }
  })
}

/**
 * Prepares a post/page body for ads. Ads off (public): editor-placed `adSlot` blocks are dropped so
 * nothing ad related is output. Ads on without a GPT path: Google `adSlot` blocks are dropped, custom
 * ones stay. Ads on and `inread` (public post route only): in-read slots are injected, unless they
 * are Google slots and there is no GPT path; with the custom source they carry the in-article pool.
 * Custom blocks get their serialized pool attached. Draft mode never injects or drops anything, ads on
 * or off (inline-editor `layout.N` paths must stay intact); it only attaches pools to custom blocks.
 * Pass `isDraft` from the route: `ads` is null when ads are off, so it cannot carry it.
 */
export function withAdsBody<T extends BodyDoc>(
  doc: T,
  ads: PageAds | null,
  { inread = false, isDraft = false }: { inread?: boolean; isDraft?: boolean } = {},
): T {
  const draft = isDraft || Boolean(ads?.isDraft)
  if (!ads) {
    if (draft || !doc.layout?.some((block) => block.blockType === 'adSlot')) return doc
    return { ...doc, layout: doc.layout.filter((block) => block.blockType !== 'adSlot') }
  }
  let result = doc
  if (!draft) {
    if (!ads.data.googleEnabled && doc.layout?.some(isGoogleBlock)) {
      result = { ...doc, layout: doc.layout.filter((block) => !isGoogleBlock(block)) }
    }
    const settings = ads.data.settings.inread
    // The document's own in-article override: off injects nothing; custom shows only the chosen ads.
    const override = inread ? doc.adOverrides?.inread : null
    const overrideMode = override?.mode === 'off' || override?.mode === 'custom' ? override.mode : null
    const custom = overrideMode === 'custom' || (overrideMode !== 'off' && settings?.source === 'custom')
    const creatives = overrideMode === 'custom' ? override?.creatives : settings?.creatives
    const options =
      inread && overrideMode !== 'off' && (custom || ads.data.googleEnabled) ? inreadOptions(ads.data.settings, ads.data.slotTypes) : null
    const injected = options ? injectInread(result, options) : null
    if (injected?.inserted) {
      const blocks = custom
        ? (injected.blocks as InreadBlock[]).map((block) =>
            block.blockType === 'adSlot' && INREAD_ID.test(String(block.id))
              ? { ...block, creatives: creatives ?? [], source: 'custom' }
              : block,
          )
        : (injected.blocks as InreadBlock[])
      result = { ...result, layout: blocks }
    }
  }
  if (!result.layout?.some(isCustomBlock)) return result
  return { ...result, layout: attachPools(result.layout, ads) }
}
