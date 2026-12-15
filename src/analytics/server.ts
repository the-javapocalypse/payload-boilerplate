import 'server-only'

import config from '@payload-config'
import { revalidateTag, unstable_cache } from 'next/cache'
import { getPayload } from 'payload'
import { cache } from 'react'

import { parseAnalyticsSettings } from './config'
import { payloadContentDirectory, type ContentDirectory } from './content'
import { CACHE_TAGS } from '@/utilities/cacheTags'

import { createProvider } from './registry'
import { ANALYTICS_CACHE_TAG, createAnalyticsService, type AnalyticsService, type CacheRunner } from './service'
import type { AnalyticsCollector } from './types'

/** Seconds a widget result is reused. */
export const ANALYTICS_TTL_SECONDS = 300

const logger = { error: (message: string) => console.error(message) }

/**
 * Next data cache (survives restarts; see HANDOFF "Caching"). Errors thrown by `fn` are not cached.
 * Outside a Next request (scripts, tests) `unstable_cache` is unavailable, so `fn` runs uncached.
 */
export const nextCacheRunner: CacheRunner = async (keyParts, tags, fn) => {
  let ranFn = false
  const tracked = async () => {
    ranFn = true
    return fn()
  }
  try {
    return await unstable_cache(tracked, ['analytics', ...keyParts], { revalidate: ANALYTICS_TTL_SECONDS, tags })()
  } catch (error) {
    if (ranFn) throw error
    return fn()
  }
}

/** Payload directory that connects on first use (the collector side never needs it). */
function lazyDirectory(): ContentDirectory {
  let inner: Promise<ContentDirectory> | null = null
  return {
    async listArticles() {
      inner ??= getPayload({ config }).then((payload) => payloadContentDirectory(payload))
      return (await inner).listArticles()
    },
    async listCreatives() {
      inner ??= getPayload({ config }).then((payload) => payloadContentDirectory(payload))
      return (await inner).listCreatives?.() ?? []
    },
  }
}

/** One service per request (React cache), so widgets share the content lookup. */
export const getAnalyticsService = cache((): AnalyticsService => {
  const content = lazyDirectory()
  const provider = createProvider(parseAnalyticsSettings(), { content, env: process.env, logger })
  return createAnalyticsService({ cache: nextCacheRunner, content, logger, provider: provider.query })
})

let collector: AnalyticsCollector | null = null

/** Process-wide collector for the ingestion endpoint. */
export function getCollector(): AnalyticsCollector {
  collector ??= createProvider(parseAnalyticsSettings(), { content: { listArticles: async () => [], listCreatives: async () => [] }, env: process.env, logger }).collector
  return collector
}

async function readCreativeIds(): Promise<string[]> {
  const payload = await getPayload({ config })
  const found = await payload.find({
    collection: 'ad-creatives',
    depth: 0,
    limit: 0,
    overrideAccess: true,
    pagination: false,
    select: {},
  })
  return found.docs.map((doc) => String(doc.id))
}

/** Ids of every custom ad (any state). Cached under the `ads` tag, which changes to ad-creatives clear. */
let readCreativeIdsCached: (() => Promise<string[]>) | null = null

/**
 * The set of ad creative ids that exist, for the ingestion endpoint to drop ad events about unknown ids
 * (anyone can post to the endpoint). Cheap: one cached CMS read, never a provider call.
 */
export async function getKnownCreativeIds(): Promise<ReadonlySet<string>> {
  readCreativeIdsCached ??= unstable_cache(readCreativeIds, ['analytics-creative-ids'], {
    revalidate: ANALYTICS_TTL_SECONDS,
    tags: [CACHE_TAGS.ads],
  })
  return new Set(await readCreativeIdsCached())
}

/** Drops every cached analytics result (Refresh button). */
export function refreshAnalyticsCache(): void {
  try {
    revalidateTag(ANALYTICS_CACHE_TAG, { expire: 0 })
  } catch {
    // outside a Next request
  }
}
