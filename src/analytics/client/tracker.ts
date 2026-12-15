/**
 * Browser tracker (lazy chunk). Sends our own events (src/analytics/events.ts) to the first-party
 * endpoint in small batches: fetch with keepalive normally, sendBeacon when the page is going away.
 * No cookies, no localStorage, no third-party script. Every browser API access is guarded so a missing
 * or blocked API (privacy modes, ad blockers) silently disables tracking instead of throwing.
 */
import type { TrackerConfig } from '../config'
import type { AdEventInput } from './ads'
import {
  EVENT_SCHEMA_VERSION,
  type AdEvent,
  type ArticleMeta,
  type ClientEvent,
  type PageType,
  type PageViewedEvent,
  type UtmParams,
} from '../events'

export const FLUSH_DELAY_MS = 2000
export const MAX_QUEUE = 10
export const MAX_BATCH = 25
export const IDLE_MS = 30_000
export const TICK_MS = 1000
/** Engaged seconds after which an engagement event is sent even while the reader stays. */
export const HEARTBEAT_SECONDS = 60
export const SESSION_IDLE_MS = 30 * 60 * 1000
export const SESSION_KEY = 'site-analytics-session'
export const CONSENT_KEY = 'site-analytics-consent'
export const CONSENT_EVENT = 'site-analytics:consent'
export const MILESTONES = [25, 50, 75, 100] as const
const ACTIVITY_EVENTS = ['scroll', 'wheel', 'mousemove', 'keydown', 'pointerdown', 'touchstart'] as const

export interface TrackerEnv {
  window: Window
  document: Document
  navigator: Navigator
  now: () => number
  randomId: () => string
}

export function browserEnv(): TrackerEnv | null {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null
  return {
    document,
    navigator: window.navigator,
    now: () => Date.now(),
    randomId: () => {
      try {
        return window.crypto.randomUUID().replace(/-/g, '')
      } catch {
        return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`
      }
    },
    window,
  }
}

/** True when the visitor opted out via Global Privacy Control or (when respected) Do Not Track. */
export function optedOut(env: Pick<TrackerEnv, 'navigator' | 'window'>, respectDnt: boolean): boolean {
  const nav = env.navigator as Navigator & { globalPrivacyControl?: boolean; msDoNotTrack?: string }
  if (nav.globalPrivacyControl === true) return true
  if (!respectDnt) return false
  const dnt = nav.doNotTrack ?? (env.window as Window & { doNotTrack?: string }).doNotTrack ?? nav.msDoNotTrack
  return dnt === '1' || dnt === 'yes'
}

export function pageTypeFor(path: string): PageType {
  if (path === '/') return 'home'
  if (path.startsWith('/posts/')) return 'article'
  if (path === '/search' || path.startsWith('/search/')) return 'search'
  if (/^\/(category|tag|author)(\/|$)/.test(path) || /^\/\d{4}(\/|$)/.test(path) || /\/page\/\d+$/.test(path)) return 'archive'
  return 'page'
}

export function utmFrom(search: string): UtmParams | undefined {
  let params: URLSearchParams
  try {
    params = new URLSearchParams(search)
  } catch {
    return undefined
  }
  const out: UtmParams = {}
  for (const key of ['source', 'medium', 'campaign', 'term', 'content'] as const) {
    const value = params.get(`utm_${key}`)
    if (value) out[key] = value.slice(0, 100)
  }
  return Object.keys(out).length ? out : undefined
}

/** The element scroll depth is measured against (see docs/themes.md, "Analytics"). */
export function findArticleElement(doc: Document): Element {
  return (
    doc.querySelector('[data-analytics-article]') ??
    doc.querySelector('main article') ??
    doc.querySelector('article') ??
    doc.querySelector('main') ??
    doc.body
  )
}

/** Percentage (0..100) of the element that has been above the bottom of the viewport. */
export function scrollDepth(element: Element, viewportHeight: number): number {
  const rect = element.getBoundingClientRect()
  if (rect.height <= 0) return 100
  const seen = viewportHeight - rect.top
  return Math.max(0, Math.min(100, Math.round((seen / rect.height) * 100)))
}

interface ArticleState {
  meta: ArticleMeta
  viewId: string
  startedAt: number
  seconds: number
  reportedSeconds: number
  maxDepth: number
  reportedDepth: number
  milestones: Set<number>
  lastActivity: number
  timer: ReturnType<typeof setInterval> | null
  cleanup: (() => void)[]
  viewEvent: ClientEvent
}

export class Tracker {
  private queue: ClientEvent[] = []
  private flushTimer: ReturnType<typeof setTimeout> | null = null
  private memorySession: { id: string; last: number } | null = null
  private lastPath: string | null = null
  private lastPageViewAt = 0
  private article: ArticleState | null = null
  private consent: boolean
  private readonly listeners: (() => void)[] = []
  readonly disabled: boolean

  constructor(
    private readonly config: TrackerConfig,
    private readonly env: TrackerEnv,
  ) {
    this.disabled = optedOut(env, config.respectDnt)
    this.consent = config.consent !== 'consent' || this.readStoredConsent()
    if (this.disabled) return
    const onHide = () => {
      if (this.env.document.visibilityState === 'hidden') {
        this.reportEngagement()
        this.flush(true)
      } else if (this.article) {
        this.article.lastActivity = this.env.now()
      }
    }
    const onPageHide = () => {
      this.reportEngagement()
      this.flush(true)
    }
    const onConsent = (event: Event) => this.setConsent((event as CustomEvent).detail !== false)
    this.listen(env.document, 'visibilitychange', onHide)
    this.listen(env.window, 'pagehide', onPageHide)
    this.listen(env.window, CONSENT_EVENT, onConsent)
  }

  private listen(target: EventTarget, type: string, handler: (event: Event) => void, options?: AddEventListenerOptions) {
    target.addEventListener(type, handler, options)
    this.listeners.push(() => target.removeEventListener(type, handler, options))
  }

  private readStoredConsent(): boolean {
    try {
      return this.env.window.sessionStorage.getItem(CONSENT_KEY) === 'granted'
    } catch {
      return false
    }
  }

  /** `consent` mode: nothing leaves the browser until granted. Denying drops what was queued. */
  setConsent(granted: boolean): void {
    if (this.config.consent !== 'consent') return
    this.consent = granted
    try {
      this.env.window.sessionStorage.setItem(CONSENT_KEY, granted ? 'granted' : 'denied')
    } catch {
      // storage blocked: the choice lasts for this page only
    }
    if (granted) this.flush(false)
    else this.queue = []
  }

  /** Random per-tab id, rotated after 30 minutes of inactivity. Memory only in `memory`/`consent` (until granted). */
  sessionId(): string {
    const now = this.env.now()
    const persist = this.config.consent === 'cookieless' || (this.config.consent === 'consent' && this.consent)
    if (persist) {
      try {
        const storage = this.env.window.sessionStorage
        const stored = JSON.parse(storage.getItem(SESSION_KEY) ?? 'null') as { id?: unknown; last?: unknown } | null
        let id = stored && typeof stored.id === 'string' && typeof stored.last === 'number' && now - stored.last < SESSION_IDLE_MS ? stored.id : null
        id ??= this.memorySession && now - this.memorySession.last < SESSION_IDLE_MS ? this.memorySession.id : this.env.randomId()
        storage.setItem(SESSION_KEY, JSON.stringify({ id, last: now }))
        this.memorySession = { id, last: now }
        return id
      } catch {
        // fall through to memory
      }
    }
    if (!this.memorySession || now - this.memorySession.last >= SESSION_IDLE_MS) this.memorySession = { id: this.env.randomId(), last: now }
    this.memorySession.last = now
    return this.memorySession.id
  }

  private base(path: string, at: number = this.env.now()) {
    return {
      pageType: pageTypeFor(path),
      path,
      sessionId: this.sessionId(),
      ts: new Date(at).toISOString(),
      v: EVENT_SCHEMA_VERSION,
    }
  }

  private enqueue(event: ClientEvent): void {
    if (this.disabled) return
    this.queue.push(event)
    if (this.queue.length > 100) this.queue.splice(0, this.queue.length - 100)
    if (this.queue.length >= MAX_QUEUE) this.flush(false)
    else if (!this.flushTimer) this.flushTimer = setTimeout(() => this.flush(false), FLUSH_DELAY_MS)
  }

  /** Sends queued events. `unloading`: prefer sendBeacon (survives page unload). */
  flush(unloading: boolean): void {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer)
      this.flushTimer = null
    }
    if (this.disabled || !this.consent) return
    while (this.queue.length) {
      const events = this.queue.splice(0, MAX_BATCH)
      this.send(JSON.stringify({ events }), unloading)
    }
  }

  private send(body: string, unloading: boolean): void {
    const { navigator, window } = this.env
    const url = this.config.endpoint
    const beacon = typeof navigator.sendBeacon === 'function'
    const canFetch = typeof window.fetch === 'function'
    if (beacon && (unloading || !canFetch)) {
      try {
        if (navigator.sendBeacon(url, new Blob([body], { type: 'text/plain;charset=UTF-8' }))) return
      } catch {
        // fall back to fetch
      }
    }
    if (!canFetch) return
    try {
      void window
        .fetch(url, {
          body,
          credentials: 'same-origin',
          headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
          keepalive: true,
          method: 'POST',
        })
        .catch(() => undefined)
    } catch {
      // blocked: ignore
    }
  }

  pageView(path: string = this.env.window.location.pathname): void {
    if (this.disabled) return
    const now = this.env.now()
    // React strict mode / duplicate effects: same path within a second is one view.
    if (path === this.lastPath && now - this.lastPageViewAt < 1000) return
    const first = this.lastPath === null
    const event: PageViewedEvent = { ...this.base(path), name: 'page_viewed', title: this.env.document.title.slice(0, 300) }
    if (first) {
      const referrer = this.env.document.referrer
      if (referrer) event.referrer = referrer
      const utm = utmFrom(this.env.window.location.search)
      if (utm) event.utm = utm
    } else if (this.lastPath) {
      event.previousPath = this.lastPath
    }
    this.lastPath = path
    this.lastPageViewAt = now
    this.enqueue(event)
  }

  /**
   * Custom ad event (src/analytics/client/ads.ts). `at`/`path` are captured by the caller, because the
   * call may have been queued until this tracker loaded. A click is flushed at once with sendBeacon: the
   * link usually navigates away, and the 2 s batch timer would be too late. Consent applies as for every
   * event (flush sends nothing until granted).
   */
  trackAd(input: AdEventInput, at?: number, path: string = this.env.window.location.pathname): void {
    if (this.disabled) return
    const { creativeId, mediaType, name, placementKey, region, slotType } = input
    const event = { ...this.base(path, at), creativeId, mediaType, name, placementKey, region, slotType } as AdEvent
    this.enqueue(event)
    if (input.name === 'ad_click') this.flush(true)
  }

  /** Starts an article view: view event, engaged-time clock, scroll milestones. Returns the stop function. */
  startArticle(meta: ArticleMeta): () => void {
    if (this.disabled) return () => undefined
    this.stopArticle()
    const { document, window } = this.env
    const path = window.location.pathname
    const now = this.env.now()
    const viewEvent: ClientEvent = { ...this.base(path), article: meta, name: 'article_viewed', viewId: this.env.randomId() }
    const state: ArticleState = {
      cleanup: [],
      lastActivity: now,
      maxDepth: 0,
      meta,
      milestones: new Set(),
      reportedDepth: 0,
      reportedSeconds: 0,
      seconds: 0,
      startedAt: now,
      timer: null,
      viewEvent,
      viewId: (viewEvent as { viewId: string }).viewId,
    }
    this.article = state
    this.enqueue(viewEvent)

    let frame: number | null = null
    const measure = () => {
      frame = null
      if (this.article !== state) return
      const depth = scrollDepth(findArticleElement(document), window.innerHeight)
      if (depth > state.maxDepth) state.maxDepth = depth
      for (const milestone of MILESTONES) {
        if (state.maxDepth >= milestone && !state.milestones.has(milestone)) {
          state.milestones.add(milestone)
          this.enqueue({ ...this.base(path), articleId: meta.id, depth: milestone, name: 'article_scroll_depth', viewId: state.viewId })
        }
      }
    }
    const schedule = () => {
      if (frame !== null) return
      if (typeof window.requestAnimationFrame === 'function') frame = window.requestAnimationFrame(measure)
      else measure()
    }
    const onActivity = () => {
      state.lastActivity = this.env.now()
    }
    const onScroll = () => {
      onActivity()
      schedule()
    }
    for (const type of ACTIVITY_EVENTS) {
      const handler = type === 'scroll' ? onScroll : onActivity
      window.addEventListener(type, handler, { passive: true })
      state.cleanup.push(() => window.removeEventListener(type, handler))
    }
    window.addEventListener('resize', schedule, { passive: true })
    state.cleanup.push(() => window.removeEventListener('resize', schedule))
    state.cleanup.push(() => {
      if (frame !== null && typeof window.cancelAnimationFrame === 'function') window.cancelAnimationFrame(frame)
    })

    state.timer = setInterval(() => {
      const t = this.env.now()
      if (document.visibilityState !== 'visible' || t - state.lastActivity >= IDLE_MS) return
      state.seconds += TICK_MS / 1000
      if (state.seconds - state.reportedSeconds >= HEARTBEAT_SECONDS) this.reportEngagement()
    }, TICK_MS)

    measure()
    return () => {
      if (this.article === state) this.stopArticle()
    }
  }

  /** Sends engaged time since the last report (and the max depth) for the current article. */
  reportEngagement(): void {
    const state = this.article
    if (!state) return
    const delta = Math.round(state.seconds - state.reportedSeconds)
    if (delta <= 0 && state.maxDepth <= state.reportedDepth) return
    state.reportedSeconds += Math.max(0, delta)
    state.reportedDepth = state.maxDepth
    this.enqueue({
      ...this.base(this.env.window.location.pathname),
      articleId: state.meta.id,
      maxScrollDepth: state.maxDepth,
      name: 'article_engaged',
      seconds: Math.max(0, delta),
      totalSeconds: Math.round(state.seconds),
      viewId: state.viewId,
    })
  }

  stopArticle(): void {
    const state = this.article
    if (!state) return
    // A view torn down at once with nothing engaged (React strict mode remount) is dropped if still queued.
    const at = this.queue.indexOf(state.viewEvent)
    if (this.env.now() - state.startedAt < 1000 && state.seconds === 0 && at >= 0) {
      this.queue = this.queue.filter((event) => !('viewId' in event) || event.viewId !== state.viewId)
    } else {
      this.reportEngagement()
    }
    if (state.timer) clearInterval(state.timer)
    for (const fn of state.cleanup) fn()
    this.article = null
  }

  destroy(): void {
    this.stopArticle()
    this.flush(true)
    for (const off of this.listeners.splice(0)) off()
  }

  /** Test/debug view of pending events. */
  pending(): readonly ClientEvent[] {
    return this.queue
  }
}

export function createBrowserTracker(config: TrackerConfig): Tracker | null {
  const env = browserEnv()
  return env ? new Tracker(config, env) : null
}
