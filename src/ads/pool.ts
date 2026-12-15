import type { AdCreative, AdSlotType, Media } from '@/payload-types'
import { mediaImage, mediaSrcSet } from '@/utilities/mediaSize'

import type { AdsData, CustomAdCreative, CustomAdFile } from './types'

const idOf = (value: unknown): string | null => {
  if (value == null || value === '') return null
  if (typeof value === 'object') {
    const id = (value as { id?: unknown }).id
    return id == null ? null : String(id)
  }
  return String(value)
}

const SAFE_URL = /^https?:\/\//i

function toFile(media: unknown, { poster = false }: { poster?: boolean } = {}): CustomAdFile | null {
  if (!media || typeof media !== 'object') return null
  const doc = media as Media
  if (!doc.url) return null
  const mime = doc.mimeType ?? ''
  if (poster) {
    const image = mediaImage(doc, 'large')
    return image ? { height: image.height, mimeType: mime || 'image/jpeg', url: image.url, width: image.width } : null
  }
  const file: CustomAdFile = { height: doc.height ?? undefined, mimeType: mime || 'image/jpeg', url: doc.url, width: doc.width ?? undefined }
  if (mime.startsWith('video/')) return file
  const srcset = mediaSrcSet(doc)
  return srcset ? { ...file, srcset } : file
}

/** Serializes one creative, or `null` when it cannot be shown (no file, unsafe link). */
export function serializeCreative(creative: AdCreative): CustomAdCreative | null {
  const media = toFile(creative.media)
  if (!media || !SAFE_URL.test(String(creative.clickUrl ?? '').trim())) return null
  const mobile = toFile(creative.mobileMedia)
  const poster = toFile(creative.poster, { poster: true })
  const mediaDoc = creative.media as Media
  return {
    alt: creative.altText?.trim() || mediaDoc.alt || creative.name,
    clickUrl: creative.clickUrl.trim(),
    endAt: creative.endAt || null,
    id: String(creative.id),
    label: creative.label?.trim() || 'Advertisement',
    media,
    ...(mobile ? { mobileMedia: mobile } : {}),
    name: creative.name,
    openInNewTab: creative.openInNewTab !== false,
    ...(poster ? { poster } : {}),
    startAt: creative.startAt || null,
    weight: Math.min(100, Math.max(1, creative.weight ?? 1)),
  }
}

/** Ids of the in-article slot types (the creatives for in-article ads must fit one of them). */
export const inreadTypeIds = (slotTypes: AdSlotType[]): string[] =>
  slotTypes.filter((type) => type.role === 'inread' || type.name.startsWith('inread')).map((type) => String(type.id))

/**
 * The serializable pool for one position. `refs` are the position's `creatives` (ids or documents,
 * depending on depth); `fitIds` are the slot type ids the position accepts. Creatives that are
 * disabled or ended (not in `data.creatives`), no longer fit (fit is only validated on save) or
 * cannot be shown are dropped. Order follows `refs`.
 */
export function buildPool(refs: unknown, data: Pick<AdsData, 'creatives'>, fitIds: string[]): CustomAdCreative[] {
  const list = Array.isArray(refs) ? refs : []
  const fit = new Set(fitIds)
  const seen = new Set<string>()
  const pool: CustomAdCreative[] = []
  for (const ref of list) {
    const id = idOf(ref)
    if (!id || seen.has(id)) continue
    seen.add(id)
    const creative = data.creatives[id]
    if (!creative) continue
    if (!(creative.slotTypes ?? []).some((slotType) => fit.has(idOf(slotType) ?? ''))) continue
    const item = serializeCreative(creative)
    if (item) pool.push(item)
  }
  return pool
}

/** `sizes` for images: the slot type's desktop and mobile widths. */
export function sizesFor(type: Pick<AdSlotType, 'desktopSizes' | 'minWidth' | 'mobileMinWidth' | 'mobileSizes'>): string {
  const wide = type.minWidth || type.desktopSizes?.[0]?.width
  const narrow = type.mobileMinWidth || type.mobileSizes?.[0]?.width || wide
  if (!wide && !narrow) return '100vw'
  if (!wide) return `${narrow}px`
  return `(min-width: 992px) ${wide}px, ${narrow ?? wide}px`
}
