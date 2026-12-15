/**
 * First-party ingestion (`POST /next/events`): origin check, privacy drops, size and rate limits, schema
 * validation, server-side enrichment, then hand-off to the configured collector. Never throws: collection
 * must not affect the page. See docs/analytics.md and docs/security.md.
 */
import type { AnalyticsSettings } from './config'
import { AD_EVENT_NAMES, LIMITS, sanitizeBatch, type AdEvent, type ClientEvent, type CollectedEvent } from './events'
import { classifyTrafficSource, deviceType, isBot } from './traffic'
import type { AnalyticsCollector } from './types'

export const RATE_WINDOW_MS = 60_000
/** Requests per window from one IP (a page sends a handful). */
export const RATE_MAX_PER_IP = 60
/** Requests per window for all clients whose IP is unknown (no trusted proxy). */
export const RATE_MAX_SHARED = 600
const MAX_TRACKED_KEYS = 10_000

export interface RateLimiter {
  /** Returns 0 when allowed, otherwise seconds until the window resets. */
  hit(key: string, max: number, now: number): number
}

export function createRateLimiter(windowMs = RATE_WINDOW_MS): RateLimiter {
  const buckets = new Map<string, { count: number; reset: number }>()
  return {
    hit(key, max, now) {
      let bucket = buckets.get(key)
      if (!bucket || bucket.reset <= now) {
        if (buckets.size >= MAX_TRACKED_KEYS) {
          for (const [k, b] of buckets) if (b.reset <= now) buckets.delete(k)
          if (buckets.size >= MAX_TRACKED_KEYS) buckets.clear()
        }
        bucket = { count: 0, reset: now + windowMs }
        buckets.set(key, bucket)
      }
      bucket.count++
      return bucket.count > max ? Math.max(1, Math.ceil((bucket.reset - now) / 1000)) : 0
    },
  }
}

export interface CollectDeps {
  settings: AnalyticsSettings
  collector: AnalyticsCollector
  /** Origins allowed besides the request's own (CSRF allowlist). */
  allowedOrigins: string[]
  /** Visitor IP when reliably known (trusted proxy), else null. */
  clientIp: (headers: Headers) => string | null
  rateLimiter: RateLimiter
  /** Schedules work after the response (Next `after`); defaults to fire-and-forget. */
  defer?: (task: () => Promise<void>) => void
  /**
   * Ids of the ad creatives that exist. When set, ad events about any other id are dropped (the endpoint
   * is public). A lookup error drops the ad events of that request: nothing unverified reaches a provider.
   */
  knownCreativeIds?: () => Promise<ReadonlySet<string>>
  /** Payload auth cookie name (signed-in users are never tracked). */
  authCookie?: string
  now?: () => number
  logger?: { error: (message: string) => void }
}

const DRAFT_COOKIE = '__prerender_bypass'

function hasCookie(header: string | null, name: string): boolean {
  if (!header) return false
  return header.split(';').some((part) => part.trim().startsWith(`${name}=`))
}

const noContent = () => new Response(null, { headers: { 'Cache-Control': 'no-store' }, status: 204 })
const fail = (status: number, message: string, headers: Record<string, string> = {}) =>
  new Response(message, { headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain', ...headers }, status })

/** Why a request is dropped without processing (privacy), or null to process it. */
export function privacyDrop(headers: Headers, settings: AnalyticsSettings, authCookie: string): string | null {
  if (headers.get('sec-gpc') === '1') return 'gpc'
  if (settings.respectDnt && headers.get('dnt') === '1') return 'dnt'
  const cookies = headers.get('cookie')
  if (hasCookie(cookies, authCookie)) return 'signed-in'
  if (hasCookie(cookies, DRAFT_COOKIE)) return 'draft'
  if (isBot(headers.get('user-agent') ?? '')) return 'bot'
  return null
}

export function originAllowed(request: Request, allowedOrigins: string[]): boolean {
  const origin = request.headers.get('origin')
  if (!origin) return request.headers.get('sec-fetch-site') === 'same-origin'
  const own = new URL(request.url).origin
  return origin === own || allowedOrigins.includes(origin)
}

export function enrich(events: ReturnType<typeof sanitizeBatch> & { ok: true }, ctx: { now: number; origin: string; userAgent: string }): CollectedEvent[] {
  const device = deviceType(ctx.userAgent)
  const receivedAt = new Date(ctx.now).toISOString()
  return events.events.map((event) => {
    if (event.name !== 'page_viewed') return { ...event, deviceType: device, receivedAt }
    const { host, source } = classifyTrafficSource({ ownOrigin: ctx.origin, referrer: event.referrer, utm: event.utm })
    // The full referrer URL never leaves this function: only its host is kept.
    const { referrer: _referrer, ...rest } = event
    return { ...rest, deviceType: device, receivedAt, trafficSource: source, ...(host ? { referrerHost: host } : {}) }
  })
}

const isAdEvent = (event: ClientEvent) => (AD_EVENT_NAMES as readonly string[]).includes(event.name)

/** Removes ad events whose creative does not exist (see `CollectDeps.knownCreativeIds`). Other events are kept. */
async function dropUnknownCreatives(events: ClientEvent[], deps: CollectDeps): Promise<ClientEvent[]> {
  if (!deps.knownCreativeIds || !events.some(isAdEvent)) return events
  let known: ReadonlySet<string> | null = null
  try {
    known = await deps.knownCreativeIds()
  } catch (error) {
    deps.logger?.error(`[analytics] creative lookup failed: ${(error as Error)?.message ?? error}`)
  }
  return events.filter((event) => !isAdEvent(event) || (known !== null && known.has((event as AdEvent).creativeId)))
}

export async function handleCollect(request: Request, deps: CollectDeps): Promise<Response> {
  const now = deps.now ?? (() => Date.now())
  if (!deps.settings.collect) return fail(404, 'Not found')
  if (!originAllowed(request, deps.allowedOrigins)) return fail(403, 'Forbidden')
  if (privacyDrop(request.headers, deps.settings, deps.authCookie ?? 'payload-token')) return noContent()

  const declared = Number(request.headers.get('content-length') ?? 0)
  if (declared > LIMITS.bodyBytes) return fail(413, 'Too large')

  const ip = deps.clientIp(request.headers)
  const wait = deps.rateLimiter.hit(ip ? `ip:${ip}` : 'shared', ip ? RATE_MAX_PER_IP : RATE_MAX_SHARED, now())
  if (wait) return fail(429, 'Too many requests', { 'Retry-After': String(wait) })

  let text: string
  try {
    text = await request.text()
  } catch {
    return fail(400, 'Bad request')
  }
  if (text.length > LIMITS.bodyBytes) return fail(413, 'Too large')
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return fail(400, 'Bad request')
  }
  const batch = sanitizeBatch(body, now())
  if (!batch.ok) return fail(400, batch.reason === 'too_many' ? 'Too many events' : 'Bad request')
  if (!batch.events.length || !deps.collector.enabled) return noContent()

  const accepted = await dropUnknownCreatives(batch.events, deps)
  if (!accepted.length) return noContent()

  const origin = new URL(request.url).origin
  const userAgent = request.headers.get('user-agent') ?? ''
  const events = enrich({ ...batch, events: accepted }, { now: now(), origin, userAgent })
  const task = async () => {
    try {
      await deps.collector.capture(events, { ip, origin, userAgent })
    } catch (error) {
      deps.logger?.error(`[analytics] capture failed: ${(error as Error)?.message ?? error}`)
    }
  }
  if (deps.defer) deps.defer(task)
  else void task()
  return noContent()
}
