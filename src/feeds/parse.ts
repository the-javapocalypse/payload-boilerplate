import { parseFeed } from 'feedsmith'

/** Normalised view of one feed entry, whatever the source format (RSS 2.0, Atom, RDF, JSON Feed). */
export type FeedItem = {
  author: string | null
  contentHtml: string
  guid: string | null
  /** Enclosure, then media:content, then media:thumbnail (absolute URLs, deduplicated, in that order). */
  imageCandidates: string[]
  link: string | null
  publishedAt: Date | null
  summaryHtml: string
  title: string
}

export type ParsedFeed = { format: 'atom' | 'json' | 'rdf' | 'rss'; items: FeedItem[]; title: string }

export class FeedParseError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'FeedParseError'
  }
}

type Rec = Record<string, unknown>

const rec = (value: unknown): Rec => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Rec) : {})
const list = (value: unknown): Rec[] => (Array.isArray(value) ? value.map(rec) : [])
const str = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

const IMAGE_EXT = /\.(?:avif|gif|jpe?g|png|webp)(?:[?#]|$)/i

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** Plain text to HTML paragraphs. */
export function textToHtml(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => `<p>${escapeHtml(part).replace(/\n/g, '<br>')}</p>`)
    .join('')
}

function toDate(value: unknown): Date | null {
  const text = str(value)
  if (!text) return null
  const date = new Date(text)
  return Number.isNaN(date.getTime()) ? null : date
}

function absolute(value: string, base: string | null): string | null {
  if (!value) return null
  try {
    return new URL(value, base ?? undefined).toString()
  } catch {
    return null
  }
}

function isImage(candidate: { medium?: unknown; type?: unknown; url: string }): boolean {
  const type = str(candidate.type).toLowerCase()
  const medium = str(candidate.medium).toLowerCase()
  if (type) return type.startsWith('image/')
  if (medium) return medium === 'image'
  return IMAGE_EXT.test(candidate.url)
}

function pushUnique(target: string[], url: string | null) {
  if (url && !target.includes(url)) target.push(url)
}

function mediaImages(media: Rec, base: string | null): { contents: string[]; thumbnails: string[] } {
  const contents: string[] = []
  const thumbnails: string[] = []
  const groups = [media, ...list(media.groups)]
  for (const group of groups) {
    for (const content of list(group.contents)) {
      const url = str(content.url)
      if (url && isImage({ medium: content.medium, type: content.type, url })) pushUnique(contents, absolute(url, base))
      for (const thumb of list(content.thumbnails)) pushUnique(thumbnails, absolute(str(thumb.url), base))
    }
    for (const thumb of list(group.thumbnails)) pushUnique(thumbnails, absolute(str(thumb.url), base))
  }
  return { contents, thumbnails }
}

function candidatesFor(enclosures: Rec[], media: Rec, extra: string[], base: string | null): string[] {
  const out: string[] = []
  for (const enclosure of enclosures) {
    const url = str(enclosure.url)
    if (url && isImage({ type: enclosure.type, url })) pushUnique(out, absolute(url, base))
  }
  const { contents, thumbnails } = mediaImages(media, base)
  for (const url of [...contents, ...thumbnails, ...extra]) pushUnique(out, url)
  return out
}

function titleFrom(title: string, html: string): string {
  if (title) return title
  const text = html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
  return text ? (text.length > 80 ? `${text.slice(0, 77)}...` : text) : 'Untitled'
}

function rssItem(item: Rec): FeedItem {
  const link = str(item.link) || null
  const guid = rec(item.guid)
  const dc = rec(item.dc)
  const summaryHtml = str(item.description)
  const contentHtml = str(rec(item.content).encoded)
  const dates = Array.isArray(dc.dates) ? dc.dates : []
  return {
    author: str((Array.isArray(dc.creators) ? dc.creators : [])[0]) || str(item.author) || null,
    contentHtml,
    guid: str(guid.value) || null,
    imageCandidates: candidatesFor(list(item.enclosures), rec(item.media), [], link),
    link,
    publishedAt: toDate(item.pubDate) ?? toDate(dates[0]),
    summaryHtml,
    title: titleFrom(str(item.title), contentHtml || summaryHtml),
  }
}

function atomText(value: unknown): string {
  const node = rec(value)
  const text = str(node.value)
  return str(node.type).toLowerCase() === 'text' ? textToHtml(text) : text
}

function atomEntry(entry: Rec): FeedItem {
  const links = list(entry.links)
  const alternate = links.find((link) => !str(link.rel) || str(link.rel) === 'alternate')
  const link = str(alternate?.href) || null
  const enclosures = links.filter((candidate) => str(candidate.rel) === 'enclosure').map((candidate) => ({ type: candidate.type, url: candidate.href }))
  const summaryHtml = atomText(entry.summary)
  const contentHtml = atomText(entry.content)
  const titleNode = rec(entry.title)
  return {
    author: str(rec(list(entry.authors)[0]).name) || null,
    contentHtml,
    guid: str(entry.id) || null,
    imageCandidates: candidatesFor(enclosures, rec(entry.media), [], link),
    link,
    publishedAt: toDate(entry.published) ?? toDate(entry.updated),
    summaryHtml,
    title: titleFrom(str(titleNode.value), contentHtml || summaryHtml),
  }
}

function jsonItem(item: Rec): FeedItem {
  const link = str(item.url) || null
  const contentHtml = str(item.content_html) || textToHtml(str(item.content_text))
  const summaryHtml = textToHtml(str(item.summary))
  const extra: string[] = []
  pushUnique(extra, absolute(str(item.image), link))
  pushUnique(extra, absolute(str(item.banner_image), link))
  const attachments = list(item.attachments).map((attachment) => ({ type: attachment.mime_type, url: attachment.url }))
  const candidates = candidatesFor(attachments, {}, extra, link)
  // JSON Feed names the preferred image explicitly: put it first.
  const preferred = extra[0]
  const imageCandidates = preferred ? [preferred, ...candidates.filter((url) => url !== preferred)] : candidates
  return {
    author: str(rec(list(item.authors)[0]).name) || null,
    contentHtml,
    guid: str(item.id) || null,
    imageCandidates,
    link,
    publishedAt: toDate(item.date_published) ?? toDate(item.date_modified),
    summaryHtml,
    title: titleFrom(str(item.title), contentHtml || summaryHtml),
  }
}

/** Parses feed XML/JSON text. Throws FeedParseError for anything that is not a feed. */
export function parseFeedText(input: string): ParsedFeed {
  const text = input.replace(/^﻿/, '').trim()
  if (!text) throw new FeedParseError('The feed is empty')
  let parsed: ReturnType<typeof parseFeed>
  try {
    parsed = parseFeed(text)
  } catch {
    throw new FeedParseError('This is not a valid RSS, Atom or JSON feed')
  }
  const feed = rec(parsed.feed)
  const title = typeof feed.title === 'string' ? feed.title.trim() : str(rec(feed.title).value)
  switch (parsed.format) {
    case 'atom':
      return { format: 'atom', items: list(feed.entries).map(atomEntry), title }
    case 'json':
      return { format: 'json', items: list(feed.items).map(jsonItem), title }
    case 'rdf':
      return { format: 'rdf', items: list(feed.items).map(rssItem), title }
    default:
      return { format: 'rss', items: list(feed.items).map(rssItem), title }
  }
}
