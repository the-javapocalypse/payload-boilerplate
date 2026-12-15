import { unstable_cache } from 'next/cache'
import { draftMode } from 'next/headers'
import { getPayload } from 'payload'
import { cache } from 'react'

import config from '@/payload.config'
import type { AdCreative, AdSlotType } from '@/payload-types'
import { CACHE_TAGS } from '@/utilities/cacheTags'

import type { AdsData, ResolvedPlacement } from './types'

/**
 * How far ahead of its start a scheduled creative is already loaded (and so can appear in the page
 * HTML). The read is cached, so a creative has to be in the data a little before its start to show up
 * on time; the browser still checks the exact `startAt`.
 */
export const SCHEDULE_LEAD_MS = 10 * 60 * 1000
/** The cached read is also rebuilt this often (seconds), so a campaign appears at most ~5 minutes after it becomes loadable. */
export const ADS_REVALIDATE_SECONDS = 300

async function readAds(): Promise<AdsData | null> {
  const payload = await getPayload({ config })
  const settings = await payload.findGlobal({ depth: 1, slug: 'ad-settings' })
  if (!settings.enabled) return null
  const googleEnabled = Boolean(String(settings.gptPath ?? '').trim())

  const nowMs = Date.now()
  const now = new Date(nowMs).toISOString()
  const horizon = new Date(nowMs + SCHEDULE_LEAD_MS).toISOString()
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
    // Enabled, not already ended and not further than SCHEDULE_LEAD_MS from starting (a creative that starts
    // next week must not be in the public HTML). The exact schedule is checked again in the browser, because
    // this read is cached.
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
          { or: [{ startAt: { exists: false } }, { startAt: { equals: null } }, { startAt: { less_than_equal: horizon } }] },
        ],
      },
    }),
  ])
  const byId: Record<string, AdCreative> = {}
  for (const creative of creatives.docs) {
    if (creative.endAt && Date.parse(creative.endAt) <= nowMs) continue
    if (creative.startAt && Date.parse(creative.startAt) > nowMs + SCHEDULE_LEAD_MS) continue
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

/** Shared across requests; the `ads` tag is cleared by `src/cacheRevalidation.ts`, and it expires by itself every 5 minutes. */
const readAdsCached = unstable_cache(readAds, ['ads-data'], { revalidate: ADS_REVALIDATE_SECONDS, tags: [CACHE_TAGS.ads] })

async function inDraft(): Promise<boolean> {
  try {
    return (await draftMode()).isEnabled
  } catch {
    return false
  }
}

/**
 * Ad settings, slot types, enabled placements and custom ads that are enabled, not ended and start within 10 minutes, or `null` when ads are off
 * (disabled): the caller then outputs nothing ad related. `googleEnabled` says whether Google
 * positions can run (a GPT path is set). Cached across requests; draft mode reads fresh.
 */
export const loadAds = cache(async (): Promise<AdsData | null> => ((await inDraft()) ? readAds() : readAdsCached()))
