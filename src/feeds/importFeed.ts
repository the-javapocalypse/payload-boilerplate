import type { Payload } from 'payload'

import { FEED_MAX_BYTES, intervalMs, LOCK_TTL_MS, MAX_ITEMS_LIMIT } from './config'
import { htmlToLexical } from './html'
import { findHeroImage, saveHeroImage } from './images'
import { buildBody, dedupeKeyFor, pickNewest, publishedAtFor, slugFor } from './map'
import { FeedParseError, parseFeedText, type FeedItem } from './parse'
import { safeFetch, type Fetcher } from './safeFetch'

export type ImportStatus = 'error' | 'ok' | 'partial' | 'running'
export type ImportSummary = { created: number; failed: number; message: string; skipped: number; status: ImportStatus }

export type ImportOptions = {
  /** Injectable so tests can serve fixtures without a network. Defaults to the SSRF-guarded fetcher. */
  fetcher?: Fetcher
  now?: Date
}

type FeedDoc = {
  appendSourceLink?: boolean | null
  contentMode?: 'excerpt' | 'full' | null
  dedupeKey?: 'guid' | 'link' | null
  defaultAuthor?: unknown
  defaultCategories?: unknown[] | null
  defaultTags?: unknown[] | null
  enabled?: boolean | null
  excerptLength?: number | null
  featuredImage?: 'auto' | 'enclosure' | 'none' | null
  fetchInterval?: string | null
  id: number | string
  importStatus?: 'draft' | 'published' | null
  maxItemsPerRun?: number | null
  setCanonical?: boolean | null
  title?: string | null
  url: string
  useItemDate?: boolean | null
}

const idOf = (value: unknown): string | null => {
  if (value && typeof value === 'object' && 'id' in value) return String((value as { id: unknown }).id)
  return value == null || value === '' ? null : String(value)
}
const idList = (value: unknown[] | null | undefined): string[] => (value ?? []).map(idOf).filter((id): id is string => Boolean(id))

/** Short, single-line, secret-free text for storing in `lastRun.message`. */
export function safeMessage(error: unknown, limit = 300): string {
  const raw = error instanceof Error ? error.message : typeof error === 'string' ? error : 'Unknown error'
  const flat = raw.replace(/\s+/g, ' ').trim() || 'Unknown error'
  return flat.length > limit ? `${flat.slice(0, limit - 1)}…` : flat
}

type FeedModel = {
  findOneAndUpdate: (filter: unknown, update: unknown, options?: unknown) => { lean: () => Promise<unknown> } & Promise<unknown>
}

/** Atomically takes the per-feed lock. False when another run holds it (until `lockedUntil`). */
async function acquireLock(payload: Payload, feedId: string, now: Date): Promise<boolean> {
  const model = (payload.db as unknown as { collections: Record<string, FeedModel> }).collections.feeds
  const result = await model.findOneAndUpdate(
    { _id: feedId, $or: [{ lockedUntil: null }, { lockedUntil: { $lt: now } }] },
    { $set: { 'lastRun.status': 'running', lockedUntil: new Date(now.getTime() + LOCK_TTL_MS) } },
    { new: true },
  )
  return Boolean(result)
}

async function release(payload: Payload, feed: FeedDoc, summary: ImportSummary, now: Date): Promise<void> {
  await payload.update({
    collection: 'feeds',
    id: feed.id,
    data: {
      lastRun: {
        at: now.toISOString(),
        created: summary.created,
        failed: summary.failed,
        message: summary.message,
        nextRunAt: new Date(now.getTime() + intervalMs(feed.fetchInterval)).toISOString(),
        skipped: summary.skipped,
        status: summary.status,
      },
      lockedUntil: null,
    },
    depth: 0,
    overrideAccess: true,
  })
}

async function alreadyImported(payload: Payload, feedId: string, key: string): Promise<boolean> {
  const found = await payload.find({
    collection: 'posts',
    depth: 0,
    limit: 1,
    overrideAccess: true,
    pagination: false,
    trash: true,
    where: { and: [{ 'feedSource.feed': { equals: feedId } }, { 'feedSource.guid': { equals: key } }] },
  })
  return found.docs.length > 0
}

async function importItem(
  payload: Payload,
  feed: FeedDoc,
  item: FeedItem,
  key: string,
  fetcher: Fetcher,
  now: Date,
  notes: string[],
): Promise<void> {
  const { bodyHtml, excerpt } = buildBody(item, {
    appendSourceLink: Boolean(feed.appendSourceLink),
    contentMode: feed.contentMode === 'excerpt' ? 'excerpt' : 'full',
    excerptLength: feed.excerptLength || 300,
  })
  const layout = bodyHtml
    ? [{ blockType: 'text' as const, content: await htmlToLexical(bodyHtml, payload.config) }]
    : []

  let heroId: string | null = null
  const mode = feed.featuredImage ?? 'auto'
  if (mode !== 'none') {
    const { image, problems } = await findHeroImage(
      { candidates: item.imageCandidates, html: item.contentHtml || item.summaryHtml, itemLink: item.link, mode },
      fetcher,
    )
    if (image) {
      try {
        heroId = await saveHeroImage(payload, image, item.title)
      } catch (error) {
        notes.push(`image save failed: ${safeMessage(error, 80)}`)
      }
    } else if (problems.length) {
      notes.push(`no image for "${item.title.slice(0, 40)}"`)
    }
  }

  const published = feed.importStatus === 'published'
  try {
    await payload.create({
      collection: 'posts',
      data: {
        _status: published ? 'published' : 'draft',
        author: idOf(feed.defaultAuthor) ?? undefined,
        categories: idList(feed.defaultCategories),
        excerpt,
        feedSource: { canonical: Boolean(feed.setCanonical && item.link), feed: String(feed.id), guid: key, sourceUrl: item.link ?? undefined },
        hero: heroId ?? undefined,
        layout,
        publishedAt: publishedAtFor(item, feed.useItemDate !== false, now).toISOString(),
        slug: slugFor(item.title, key),
        tags: idList(feed.defaultTags),
        title: item.title.slice(0, 300),
      } as never,
      depth: 0,
      draft: !published,
      overrideAccess: true,
    })
  } catch (error) {
    // Do not leave an orphaned download in the media library.
    if (heroId) await payload.delete({ collection: 'media', id: heroId, overrideAccess: true }).catch(() => undefined)
    throw error
  }
}

/**
 * Imports new items of one feed as posts. Idempotent (items already imported are skipped), sequential
 * (no parallel Payload calls) and guarded by a per-feed lock so scheduled and manual runs never overlap.
 * Failures are recorded on the feed (`lastRun`) instead of thrown, except for a missing feed.
 */
export async function importFeed(payload: Payload, feedId: number | string, options: ImportOptions = {}): Promise<ImportSummary> {
  const now = options.now ?? new Date()
  const fetcher = options.fetcher ?? safeFetch
  const id = String(feedId)

  const feed = (await payload.findByID({ collection: 'feeds', id, depth: 0, overrideAccess: true })) as unknown as FeedDoc

  if (!(await acquireLock(payload, id, now))) {
    return { created: 0, failed: 0, message: 'Another import of this feed is already running.', skipped: 0, status: 'running' }
  }

  let summary: ImportSummary
  try {
    summary = await runImport(payload, feed, fetcher, now)
  } catch (error) {
    summary = { created: 0, failed: 0, message: safeMessage(error), skipped: 0, status: 'error' }
  }
  await release(payload, feed, summary, now)
  return summary
}

async function runImport(payload: Payload, feed: FeedDoc, fetcher: Fetcher, now: Date): Promise<ImportSummary> {
  let items: FeedItem[]
  try {
    const response = await fetcher(feed.url, { maxBytes: FEED_MAX_BYTES })
    items = parseFeedText(response.body.toString('utf8')).items
  } catch (error) {
    const message = error instanceof FeedParseError ? error.message : `Could not fetch the feed: ${safeMessage(error)}`
    return { created: 0, failed: 0, message, skipped: 0, status: 'error' }
  }

  const max = Math.min(Math.max(feed.maxItemsPerRun ?? 10, 1), MAX_ITEMS_LIMIT)
  const dedupe = feed.dedupeKey === 'link' ? 'link' : 'guid'
  let created = 0
  let skipped = 0
  let failed = 0
  const errors: string[] = []
  const notes: string[] = []
  const seen = new Set<string>()

  for (const item of pickNewest(items, max)) {
    const key = dedupeKeyFor(item, dedupe)
    if (!key) {
      failed += 1
      errors.push(`"${item.title.slice(0, 40)}" has no guid or link`)
      continue
    }
    try {
      if (seen.has(key) || (await alreadyImported(payload, String(feed.id), key))) {
        skipped += 1
        continue
      }
      seen.add(key)
      await importItem(payload, feed, item, key, fetcher, now, notes)
      created += 1
    } catch (error) {
      failed += 1
      errors.push(`"${item.title.slice(0, 40)}": ${safeMessage(error, 120)}`)
    }
  }

  const status: ImportStatus = failed === 0 ? 'ok' : created + skipped > 0 ? 'partial' : 'error'
  const parts = [`Created ${created}, skipped ${skipped}, failed ${failed}.`]
  if (errors.length) parts.push(errors.slice(0, 3).join('; '))
  if (notes.length) parts.push(`Notes: ${notes.slice(0, 3).join('; ')}`)
  return { created, failed, message: safeMessage(parts.join(' '), 900), skipped, status }
}
