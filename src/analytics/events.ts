/**
 * Our own event vocabulary (schema v1). The browser tracker produces `ClientEvent`s, the collect endpoint
 * validates them with `sanitizeBatch` and enriches them into `CollectedEvent`s, and collectors map those
 * to their backend. Pure and dependency-free: safe for the client bundle and for any backend.
 */
import type { TermRef, TrafficSource } from './types'

export const EVENT_SCHEMA_VERSION = 1 as const

export const AD_EVENT_NAMES = ['ad_impression', 'ad_click', 'ad_video_start', 'ad_video_complete'] as const
export type AdEventName = (typeof AD_EVENT_NAMES)[number]

export const EVENT_NAMES = ['page_viewed', 'article_viewed', 'article_engaged', 'article_scroll_depth', ...AD_EVENT_NAMES] as const
export type EventName = (typeof EVENT_NAMES)[number]

export const PAGE_TYPES = ['article', 'page', 'home', 'archive', 'search', 'other'] as const
export type PageType = (typeof PAGE_TYPES)[number]

export const DEVICE_TYPES = ['desktop', 'mobile', 'tablet'] as const
export type DeviceType = (typeof DEVICE_TYPES)[number]

export interface UtmParams {
  source?: string
  medium?: string
  campaign?: string
  term?: string
  content?: string
}

/** Public metadata of an article, as rendered on the page. No personal data. */
export interface ArticleMeta {
  id: string
  slug: string
  title: string
  categories: TermRef[]
  tags: TermRef[]
  author?: string
  publishedAt?: string
  readingMinutes?: number
}

interface BaseEvent {
  v: typeof EVENT_SCHEMA_VERSION
  /** Client timestamp, ISO 8601. */
  ts: string
  sessionId: string
  /** Pathname only. */
  path: string
  pageType: PageType
}

export interface PageViewedEvent extends BaseEvent {
  name: 'page_viewed'
  title: string
  /** Full referrer URL as seen by the client; the server reduces it to a host. */
  referrer?: string
  /** Previous in-site path (client-side navigation). */
  previousPath?: string
  utm?: UtmParams
}

export interface ArticleViewedEvent extends BaseEvent {
  name: 'article_viewed'
  viewId: string
  article: ArticleMeta
}

export interface ArticleEngagedEvent extends BaseEvent {
  name: 'article_engaged'
  viewId: string
  articleId: string
  /** Engaged seconds since the previous engagement event of this view. */
  seconds: number
  totalSeconds: number
  /** 0..100 */
  maxScrollDepth: number
}

export interface ArticleScrollDepthEvent extends BaseEvent {
  name: 'article_scroll_depth'
  viewId: string
  articleId: string
  depth: 25 | 50 | 75 | 100
}

export const AD_REGIONS = ['top', 'sidebar', 'afterContent', 'stickyFooter', 'interstitial', 'inread', 'block'] as const
export type AdRegion = (typeof AD_REGIONS)[number]

export const AD_MEDIA_TYPES = ['image', 'video'] as const
export type AdMediaType = (typeof AD_MEDIA_TYPES)[number]

/** Custom (self-hosted) ad events. Public ids and enums only, no personal data. */
interface AdBaseEvent extends BaseEvent {
  /** `ad-creatives` document id. */
  creativeId: string
  /** Placement id, `block:<blockId>`, `inread:<n>` or `interstitial`. */
  placementKey: string
  /** Slot type name, e.g. banner300x250. */
  slotType: string
  region: AdRegion
  mediaType: AdMediaType
}

export interface AdImpressionEvent extends AdBaseEvent {
  name: 'ad_impression'
}
export interface AdClickEvent extends AdBaseEvent {
  name: 'ad_click'
}
export interface AdVideoStartEvent extends AdBaseEvent {
  name: 'ad_video_start'
}
export interface AdVideoCompleteEvent extends AdBaseEvent {
  name: 'ad_video_complete'
}
export type AdEvent = AdImpressionEvent | AdClickEvent | AdVideoStartEvent | AdVideoCompleteEvent

export type ClientEvent = PageViewedEvent | ArticleViewedEvent | ArticleEngagedEvent | ArticleScrollDepthEvent | AdEvent

/** Server-side enrichment; never accepted from the client. */
export interface EventEnrichment {
  receivedAt: string
  deviceType: DeviceType
  /** page_viewed only. */
  trafficSource?: TrafficSource
  /** page_viewed only, external referrers only. */
  referrerHost?: string
}

export type CollectedEvent = ClientEvent & EventEnrichment

// ---------- Limits ----------

export const LIMITS = {
  /** Max request body in bytes. */
  bodyBytes: 32 * 1024,
  /** Max events per request. */
  eventsPerBatch: 25,
  id: 64,
  /** `block:<id>` / `inread:<n>` style keys. */
  placementKey: 100,
  slug: 200,
  title: 300,
  path: 512,
  url: 1024,
  utm: 100,
  terms: 20,
  /** Max engaged seconds a single flush may report (longer gaps are clamped). */
  secondsPerFlush: 3600,
  /** Accepted clock skew between client and server. */
  skewMs: 24 * 60 * 60 * 1000,
} as const

// ---------- Validation ----------

const ID_RE = /^[A-Za-z0-9_-]+$/

function str(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined
  // Drop control characters, collapse whitespace.
  const clean = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
  return clean ? clean.slice(0, max) : undefined
}

function id(value: unknown): string | undefined {
  const raw = typeof value === 'number' && Number.isFinite(value) ? String(value) : value
  const clean = str(raw, LIMITS.id)
  return clean && ID_RE.test(clean) ? clean : undefined
}

/** Like `id`, but an over-long value is rejected instead of truncated (a cut-off id would point at nothing). */
function exactId(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > LIMITS.id ? undefined : id(value)
}

/** `<id>`, `<word>:<id>` (`block:abc`, `inread:2`) or `interstitial`. */
function placementKey(value: unknown): string | undefined {
  if (typeof value === 'string' && value.length > LIMITS.placementKey) return undefined
  const clean = str(value, LIMITS.placementKey)
  return clean && /^[A-Za-z0-9_-]+(:[A-Za-z0-9_-]+)?$/.test(clean) ? clean : undefined
}

function slug(value: unknown): string | undefined {
  const clean = str(value, LIMITS.slug)
  return clean && /^[\p{L}\p{N}_.~%-]+$/u.test(clean) ? clean : undefined
}

function path(value: unknown): string | undefined {
  const clean = str(value, LIMITS.path)
  if (!clean || !clean.startsWith('/') || clean.startsWith('//')) return undefined
  return clean.split(/[?#]/)[0]
}

function num(value: unknown, min: number, max: number): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  return Math.min(max, Math.max(min, value))
}

function oneOf<T extends string>(value: unknown, options: readonly T[]): T | undefined {
  return typeof value === 'string' && (options as readonly string[]).includes(value) ? (value as T) : undefined
}

function terms(value: unknown): TermRef[] {
  if (!Array.isArray(value)) return []
  const out: TermRef[] = []
  for (const entry of value.slice(0, LIMITS.terms)) {
    if (!entry || typeof entry !== 'object') continue
    const s = slug((entry as TermRef).slug)
    const name = str((entry as TermRef).name, LIMITS.title)
    if (s) out.push({ name: name ?? s, slug: s })
  }
  return out
}

function utm(value: unknown): UtmParams | undefined {
  if (!value || typeof value !== 'object') return undefined
  const out: UtmParams = {}
  for (const key of ['source', 'medium', 'campaign', 'term', 'content'] as const) {
    const v = str((value as UtmParams)[key], LIMITS.utm)
    if (v) out[key] = v.toLowerCase()
  }
  return Object.keys(out).length ? out : undefined
}

function timestamp(value: unknown, now: number): string {
  const parsed = typeof value === 'string' ? Date.parse(value) : NaN
  if (!Number.isFinite(parsed) || Math.abs(parsed - now) > LIMITS.skewMs) return new Date(now).toISOString()
  return new Date(parsed).toISOString()
}

function article(value: unknown): ArticleMeta | undefined {
  if (!value || typeof value !== 'object') return undefined
  const raw = value as Record<string, unknown>
  const articleId = id(raw.id)
  const articleSlug = slug(raw.slug)
  if (!articleId || !articleSlug) return undefined
  const meta: ArticleMeta = {
    categories: terms(raw.categories),
    id: articleId,
    slug: articleSlug,
    tags: terms(raw.tags),
    title: str(raw.title, LIMITS.title) ?? articleSlug,
  }
  const author = str(raw.author, LIMITS.title)
  if (author) meta.author = author
  const published = typeof raw.publishedAt === 'string' && Number.isFinite(Date.parse(raw.publishedAt)) ? raw.publishedAt : undefined
  if (published) meta.publishedAt = new Date(published).toISOString()
  const minutes = num(raw.readingMinutes, 0, 600)
  if (minutes !== undefined) meta.readingMinutes = Math.round(minutes)
  return meta
}

/** Validates one event. Returns null for anything that does not match schema v1. */
export function sanitizeEvent(input: unknown, now: number = Date.now()): ClientEvent | null {
  if (!input || typeof input !== 'object') return null
  const raw = input as Record<string, unknown>
  const name = oneOf(raw.name, EVENT_NAMES)
  const sessionId = id(raw.sessionId)
  const eventPath = path(raw.path)
  if (!name || raw.v !== EVENT_SCHEMA_VERSION || !sessionId || !eventPath) return null
  const base = {
    pageType: oneOf(raw.pageType, PAGE_TYPES) ?? 'other',
    path: eventPath,
    sessionId,
    ts: timestamp(raw.ts, now),
    v: EVENT_SCHEMA_VERSION,
  } as const

  switch (name) {
    case 'page_viewed': {
      const event: PageViewedEvent = { ...base, name, title: str(raw.title, LIMITS.title) ?? '' }
      const referrer = str(raw.referrer, LIMITS.url)
      if (referrer && /^https?:\/\//i.test(referrer)) event.referrer = referrer
      const previousPath = path(raw.previousPath)
      if (previousPath) event.previousPath = previousPath
      const params = utm(raw.utm)
      if (params) event.utm = params
      return event
    }
    case 'article_viewed': {
      const viewId = id(raw.viewId)
      const meta = article(raw.article)
      if (!viewId || !meta) return null
      return { ...base, article: meta, name, viewId }
    }
    case 'article_engaged': {
      const viewId = id(raw.viewId)
      const articleId = id(raw.articleId)
      const seconds = num(raw.seconds, 0, LIMITS.secondsPerFlush)
      if (!viewId || !articleId || seconds === undefined) return null
      return {
        ...base,
        articleId,
        maxScrollDepth: Math.round(num(raw.maxScrollDepth, 0, 100) ?? 0),
        name,
        seconds: Math.round(seconds),
        totalSeconds: Math.round(num(raw.totalSeconds, 0, 24 * 3600) ?? seconds),
        viewId,
      }
    }
    case 'article_scroll_depth': {
      const viewId = id(raw.viewId)
      const articleId = id(raw.articleId)
      const depth = raw.depth
      if (!viewId || !articleId || (depth !== 25 && depth !== 50 && depth !== 75 && depth !== 100)) return null
      return { ...base, articleId, depth, name, viewId }
    }
    case 'ad_impression':
    case 'ad_click':
    case 'ad_video_start':
    case 'ad_video_complete': {
      const creativeId = exactId(raw.creativeId)
      const key = placementKey(raw.placementKey)
      const slotType = exactId(raw.slotType)
      const region = oneOf(raw.region, AD_REGIONS)
      const mediaType = oneOf(raw.mediaType, AD_MEDIA_TYPES)
      if (!creativeId || !key || !slotType || !region || !mediaType) return null
      return { ...base, creativeId, mediaType, name, placementKey: key, region, slotType }
    }
  }
}

export type BatchResult = { ok: true; events: ClientEvent[]; dropped: number } | { ok: false; reason: 'shape' | 'too_many' }

/** Validates a request body `{ events: [...] }`. Invalid events are dropped, not fatal. */
export function sanitizeBatch(body: unknown, now: number = Date.now()): BatchResult {
  if (!body || typeof body !== 'object' || !Array.isArray((body as { events?: unknown }).events)) {
    return { ok: false, reason: 'shape' }
  }
  const list = (body as { events: unknown[] }).events
  if (list.length > LIMITS.eventsPerBatch) return { ok: false, reason: 'too_many' }
  const events: ClientEvent[] = []
  for (const entry of list) {
    const event = sanitizeEvent(entry, now)
    if (event) events.push(event)
  }
  return { dropped: list.length - events.length, events, ok: true }
}
