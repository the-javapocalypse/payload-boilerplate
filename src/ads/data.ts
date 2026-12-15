import { unstable_cache } from 'next/cache'
import { draftMode } from 'next/headers'
import { getPayload } from 'payload'
import { cache } from 'react'

import config from '@/payload.config'
import type { AdCreative, AdSlotType } from '@/payload-types'
import { CACHE_TAGS } from '@/utilities/cacheTags'

import type { AdsData, ResolvedPlacement } from './types'

async function readAds(): Promise<AdsData | null> {
  const payload = await getPayload({ config })
  const settings = await payload.findGlobal({ depth: 1, slug: 'ad-settings' })
  if (!settings.enabled) return null
  const googleEnabled = Boolean(String(settings.gptPath ?? '').trim())

  const now = new Date().toISOString()
  const [slotTypes, placements, creatives] = await Promise.all([
    payload.find({ collection: 'ad-slot-types', depth: 0, limit: 0, pagination: false, sort: 'name' }),
    payload.find({
      collection: 'ad-placements',
      depth: 1,
      limit: 0,
      pagination: false,
      sort: 'order',
      where: { enabled: { not_equals: false } },
    }),
    // Enabled and not already ended. The schedule is checked again in the browser, because this read is cached.
    payload.find({
      collection: 'ad-creatives',
      depth: 1,
      overrideAccess: true,
      limit: 0,
      pagination: false,
      where: {
        and: [
          { enabled: { not_equals: false } },
          { or: [{ endAt: { exists: false } }, { endAt: { equals: null } }, { endAt: { greater_than: now } }] },
        ],
      },
    }),
  ])
  const byId: Record<string, AdCreative> = {}
  for (const creative of creatives.docs) {
    if (creative.endAt && Date.parse(creative.endAt) <= Date.parse(now)) continue
    byId[String(creative.id)] = creative
  }
  return {
    creatives: byId,
    googleEnabled,
    placements: placements.docs.filter(
      (placement): placement is ResolvedPlacement => typeof placement.slotType === 'object' && placement.slotType !== null,
    ),
    settings,
    slotTypes: slotTypes.docs as AdSlotType[],
  }
}

/** Shared across requests; the `ads` tag is cleared by `src/cacheRevalidation.ts`. */
const readAdsCached = unstable_cache(readAds, ['ads-data'], { tags: [CACHE_TAGS.ads] })

async function inDraft(): Promise<boolean> {
  try {
    return (await draftMode()).isEnabled
  } catch {
    return false
  }
}

/**
 * Ad settings, slot types, enabled placements and live-able custom ads, or `null` when ads are off
 * (disabled): the caller then outputs nothing ad related. `googleEnabled` says whether Google
 * positions can run (a GPT path is set). Cached across requests; draft mode reads fresh.
 */
export const loadAds = cache(async (): Promise<AdsData | null> => ((await inDraft()) ? readAds() : readAdsCached()))
