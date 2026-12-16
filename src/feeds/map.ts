import crypto from 'node:crypto'

import { slugify } from '../utilities/slugify'
import { makeExcerpt, sanitizeFeedHtml } from './html'
import type { FeedItem } from './parse'

export type MapOptions = {
  appendSourceLink: boolean
  contentMode: 'excerpt' | 'full'
  excerptLength: number
}

/** The key that identifies an item across runs. `guid` falls back to the link, then (guid mode only) to nothing. */
export function dedupeKeyFor(item: FeedItem, mode: 'guid' | 'link'): string | null {
  const key = mode === 'link' ? item.link : item.guid || item.link
  const trimmed = key?.trim()
  return trimmed ? trimmed.slice(0, 1000) : null
}

/** Items newest first (undated items keep their feed order after dated ones), cut to `max`. */
export function pickNewest(items: FeedItem[], max: number): FeedItem[] {
  return items
    .map((item, index) => ({ index, item }))
    .sort((a, b) => {
      const at = a.item.publishedAt?.getTime()
      const bt = b.item.publishedAt?.getTime()
      if (at != null && bt != null) return bt - at || a.index - b.index
      if (at != null) return -1
      if (bt != null) return 1
      return a.index - b.index
    })
    .slice(0, max)
    .map(({ item }) => item)
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function hostOf(link: string): string {
  try {
    return new URL(link).hostname
  } catch {
    return link
  }
}

/** Sanitised body HTML and plain excerpt for an item, following the feed's content mode. */
export function buildBody(item: FeedItem, options: MapOptions): { bodyHtml: string; excerpt: string } {
  const full = item.contentHtml || item.summaryHtml
  const excerptSource = item.summaryHtml || item.contentHtml
  const excerpt = makeExcerpt(excerptSource, options.excerptLength)
  const parts: string[] = []
  if (options.contentMode === 'excerpt') {
    if (excerpt) parts.push(`<p>${escapeAttr(excerpt)}</p>`)
    if (item.link) parts.push(`<p><a href="${escapeAttr(item.link)}">Read the original</a></p>`)
  } else {
    parts.push(sanitizeFeedHtml(full, item.link))
  }
  if (options.appendSourceLink && item.link && options.contentMode === 'full') {
    parts.push(`<p>Originally published at <a href="${escapeAttr(item.link)}">${escapeAttr(hostOf(item.link))}</a>.</p>`)
  }
  return { bodyHtml: sanitizeFeedHtml(parts.join(''), item.link), excerpt }
}

/** publishedAt for the post: the item's date (never in the future) or `now`. */
export function publishedAtFor(item: FeedItem, useItemDate: boolean, now: Date): Date {
  if (!useItemDate || !item.publishedAt) return now
  return item.publishedAt.getTime() > now.getTime() ? now : item.publishedAt
}

/** Slug seed used when the title has nothing slug-able (e.g. only non-latin letters). */
export function fallbackSlug(key: string): string {
  return `imported-${crypto.createHash('sha1').update(key).digest('hex').slice(0, 10)}`
}

export function slugFor(title: string, key: string): string {
  return slugify(title) ? '' : fallbackSlug(key)
}
