import { unstable_cache } from 'next/cache'
import { draftMode } from 'next/headers'
import { getPayload } from 'payload'
import { cache } from 'react'

import config from '@/payload.config'
import type { AdSlotType } from '@/payload-types'
import { CACHE_TAGS } from '@/utilities/cacheTags'

import type { AdsData, ResolvedPlacement } from './types'

async function readAds(): Promise<AdsData | null> {
  const payload = await getPayload({ config })
  const settings = await payload.findGlobal({ depth: 1, slug: 'ad-settings' })
  if (!settings.enabled || !String(settings.gptPath ?? '').trim()) return null

  const [slotTypes, placements] = await Promise.all([
    payload.find({ collection: 'ad-slot-types', depth: 0, limit: 0, pagination: false, sort: 'name' }),
    payload.find({
      collection: 'ad-placements',
      depth: 1,
      limit: 0,
      pagination: false,
      sort: 'order',
      where: { enabled: { not_equals: false } },
    }),
  ])
  return {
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
 * Ad settings, slot types and enabled placements, or `null` when ads are off (disabled, or no GPT
 * path): the caller then outputs nothing ad related. Cached across requests; draft mode reads fresh.
 */
export const loadAds = cache(async (): Promise<AdsData | null> => ((await inDraft()) ? readAds() : readAdsCached()))
