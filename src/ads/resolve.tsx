import { draftMode } from 'next/headers'
import { getPayload, type Payload } from 'payload'
import React from 'react'

import config from '@/payload.config'

import { AdSlot } from './AdSlot'
import { AdPage } from './client/AdPage'
import { toClientConfig } from './config'
import { loadAds } from './data'
import { inreadOptions, injectInread, type InreadBlock } from './inread'
import { placementsFor } from './placements'
import { buildTargeting, type AdCategory } from './targeting'
import type { AdPageType, AdRegion, AdsClientConfig, AdsData, ResolvedPlacement, Targeting } from './types'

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

const slotElements = (placements: ResolvedPlacement[]) =>
  placements.map((placement) => (
    <AdSlot
      device={placement.devices}
      index={placement.slotIndex}
      key={placement.id}
      style={placement.wrapperStyle}
      type={placement.slotType}
    />
  ))

/**
 * Everything a route needs for ads: page targeting plus the rendered regions. `null` when ads are off
 * (disabled, no GPT path): the route then renders exactly what it did before ads existed.
 */
export async function resolvePageAds({
  categories,
  doc,
  pageType,
  path,
}: {
  /** The post's categories, or the category of a category archive. */
  categories?: CategoryRef[] | CategoryRef
  /** The document being shown (post, page); its id becomes `artid`. */
  doc?: { id?: unknown } | null
  pageType: AdPageType
  path: string
}): Promise<PageAds | null> {
  const data = await loadAds()
  if (!data) return null
  const payload = await getPayload({ config })
  const { isEnabled: isDraft } = await draftMode()
  const resolved = categories ? await resolveAdCategories(payload, categories) : { categories: [], ids: [] }
  const grouped = placementsFor({ categoryIds: resolved.ids, pageType, placements: data.placements })
  const region = (key: AdRegion, className: string) =>
    grouped[key].length ? <div className={`ads-region ${className}`}>{slotElements(grouped[key])}</div> : null

  return {
    config: toClientConfig(data.settings, data.slotTypes),
    data,
    isDraft,
    pageType,
    path,
    regions: {
      afterContent: region('afterContent', 'ads-region-after-content'),
      interstitial: region('interstitial', 'ads-region-interstitial'),
      sidebar: grouped.sidebar.length ? <>{slotElements(grouped.sidebar)}</> : null,
      skin: grouped.skin.length ? (
        <div aria-hidden="true" className="ads-skin">
          {slotElements(grouped.skin)}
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
 * after it, plus the client `AdPage` (never in draft mode: editors see dashed placeholders only).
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
      {ads.isDraft ? null : (
        <AdPage config={ads.config} key={ads.path} pageType={ads.pageType} targeting={ads.targeting} />
      )}
    </>
  )
}

type BodyDoc = { content?: unknown; layout?: InreadBlock[] | null }

/**
 * Prepares a post/page body for ads. Ads off (public): editor-placed `adSlot` blocks are dropped so
 * nothing ad related is output. Ads on and `inread` (public post route only): in-read slots are
 * injected. Draft mode never touches the body, ads on or off (inline-editor `layout.N` paths must stay intact); pass `isDraft` from the route.
 */
export function withAdsBody<T extends BodyDoc>(
  doc: T,
  ads: PageAds | null,
  { inread = false, isDraft = false }: { inread?: boolean; /** Draft state from the route; `ads` is null when ads are off, so it cannot carry it. */ isDraft?: boolean } = {},
): T {
  if (isDraft || ads?.isDraft) return doc
  if (!ads) {
    if (!doc.layout?.some((block) => block.blockType === 'adSlot')) return doc
    return { ...doc, layout: doc.layout.filter((block) => block.blockType !== 'adSlot') }
  }
  if (!inread) return doc
  const options = inreadOptions(ads.data.settings, ads.data.slotTypes)
  if (!options) return doc
  const result = injectInread(doc, options)
  return result.inserted ? { ...doc, layout: result.blocks as InreadBlock[] } : doc
}
