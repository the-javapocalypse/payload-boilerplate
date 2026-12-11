// @vitest-environment jsdom
import '../helpers/nextMocks'

import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AnalyticsRoot } from '@/analytics/client/AnalyticsRoot'
import { getTracker, resetBridge, setTracker, withTracker } from '@/analytics/client/bridge'
import { TrackArticle } from '@/analytics/client/TrackArticle'
import {
  CONSENT_EVENT,
  CONSENT_KEY,
  createBrowserTracker,
  FLUSH_DELAY_MS,
  findArticleElement,
  HEARTBEAT_SECONDS,
  IDLE_MS,
  optedOut,
  pageTypeFor,
  scrollDepth,
  SESSION_IDLE_MS,
  SESSION_KEY,
  Tracker,
  utmFrom,
  type TrackerEnv,
} from '@/analytics/client/tracker'
import type { TrackerConfig } from '@/analytics/config'
import type { ArticleMeta, ClientEvent } from '@/analytics/events'

import { act, renderClient } from '../helpers/client'
import { resetNextMocks, setPathname } from '../helpers/nextMocks'

const CONFIG: TrackerConfig = { consent: 'cookieless', endpoint: '/next/events', respectDnt: true }
const ARTICLE: ArticleMeta = { categories: [{ name: 'Travel', slug: 'travel' }], id: '7', slug: 'kyoto', tags: [], title: 'Kyoto' }

let sent: { body: string; via: 'beacon' | 'fetch' }[]
let fetchMock: ReturnType<typeof vi.fn>
let beaconMock: ReturnType<typeof vi.fn>
let ids: number

class TestBlob {
  readonly type: string
  constructor(
    readonly parts: string[],
    options: { type?: string } = {},
  ) {
    this.type = options.type ?? ''
  }
}
const created: Tracker[] = []

/** Every tracker made in a test is destroyed afterwards, so window listeners never leak between tests. */
function mk(config: TrackerConfig, env: TrackerEnv): Tracker {
  const tracker = new Tracker(config, env)
  created.push(tracker)
  return tracker
}

function events(): ClientEvent[] {
  return sent.flatMap((s) => (JSON.parse(s.body) as { events: ClientEvent[] }).events)
}

function makeEnv(overrides: { navigator?: Record<string, unknown>; window?: Record<string, unknown> } = {}): TrackerEnv {
  const nav = Object.create(window.navigator, {
    doNotTrack: { value: null, writable: true },
    sendBeacon: { value: beaconMock, writable: true },
    ...Object.fromEntries(Object.entries(overrides.navigator ?? {}).map(([k, v]) => [k, { value: v, writable: true }])),
  }) as Navigator
  const win = window as Window & typeof globalThis
  win.fetch = fetchMock as never
  for (const [k, v] of Object.entries(overrides.window ?? {})) (win as unknown as Record<string, unknown>)[k] = v
  return { document, navigator: nav, now: () => Date.now(), randomId: () => `id${++ids}`, window: win }
}

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: state })
  document.dispatchEvent(new Event('visibilitychange'))
}

function mountArticle(top: number, height: number) {
  document.body.innerHTML = `<main><article id="post">text</article><article class="comment">c</article></main>`
  const el = document.getElementById('post')!
  el.getBoundingClientRect = () => ({ bottom: top + height, height, left: 0, right: 0, top, width: 0, x: 0, y: top, toJSON: () => ({}) })
  return el
}

beforeEach(() => {
  resetNextMocks()
  resetBridge()
  vi.useFakeTimers({ now: Date.parse('2026-12-10T12:00:00Z') })
  sent = []
  ids = 0
  fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
    sent.push({ body: String(init.body), via: 'fetch' })
    return new Response(null, { status: 204 })
  })
  beaconMock = vi.fn((_url: string, blob: TestBlob) => {
    sent.push({ body: blob.parts.join(''), via: 'beacon' })
    return true
  })
  // jsdom's Blob cannot be read back synchronously; the tracker only constructs one.
  vi.stubGlobal('Blob', TestBlob)
  window.sessionStorage.clear()
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 })
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
  Object.defineProperty(document, 'referrer', { configurable: true, value: 'https://www.google.com/' })
  window.history.replaceState({}, '', '/posts/kyoto?utm_source=news&utm_medium=email')
  document.title = 'Kyoto - Site'
  ;(window as unknown as Record<string, unknown>).requestAnimationFrame = undefined
})

afterEach(() => {
  for (const tracker of created.splice(0)) tracker.destroy()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('helpers', () => {
  it('detects opt-outs', () => {
    expect(optedOut({ navigator: { globalPrivacyControl: true } as never, window }, false)).toBe(true)
    expect(optedOut({ navigator: { doNotTrack: '1' } as never, window }, true)).toBe(true)
    expect(optedOut({ navigator: { doNotTrack: '1' } as never, window }, false)).toBe(false)
    expect(optedOut({ navigator: { msDoNotTrack: 'yes' } as never, window }, true)).toBe(true)
    expect(optedOut({ navigator: {} as never, window: { doNotTrack: '1' } as never }, true)).toBe(true)
    expect(optedOut({ navigator: { doNotTrack: 'unspecified' } as never, window }, true)).toBe(false)
  })

  it('classifies paths and reads UTM parameters', () => {
    expect(pageTypeFor('/')).toBe('home')
    expect(pageTypeFor('/posts/a')).toBe('article')
    expect(pageTypeFor('/search')).toBe('search')
    expect(pageTypeFor('/category/travel')).toBe('archive')
    expect(pageTypeFor('/2026/11')).toBe('archive')
    expect(pageTypeFor('/journal/page/2')).toBe('archive')
    expect(pageTypeFor('/about')).toBe('page')
    expect(utmFrom('?utm_source=x&utm_campaign=y&other=1')).toEqual({ campaign: 'y', source: 'x' })
    expect(utmFrom('')).toBeUndefined()
  })

  it('finds the article element and measures depth against it', () => {
    document.body.innerHTML = '<div data-analytics-article id="a"></div><main><article id="b"></article></main>'
    expect(findArticleElement(document).id).toBe('a')
    document.body.innerHTML = '<article id="x"></article><main><article id="b"></article></main>'
    expect(findArticleElement(document).id).toBe('b')
    document.body.innerHTML = '<article id="x"></article>'
    expect(findArticleElement(document).id).toBe('x')
    document.body.innerHTML = '<main id="m"></main>'
    expect(findArticleElement(document).id).toBe('m')
    document.body.innerHTML = ''
    expect(findArticleElement(document)).toBe(document.body)
    const el = mountArticle(400, 1600)
    expect(scrollDepth(el, 800)).toBe(25)
    el.getBoundingClientRect = () => ({ height: 0, top: 0 }) as DOMRect
    expect(scrollDepth(el, 800)).toBe(100)
  })
})

describe('Tracker', () => {
  it('sends a landing page view with referrer and UTM, then in-site navigation context', async () => {
    const tracker = mk(CONFIG, makeEnv())
    tracker.pageView('/posts/kyoto')
    tracker.pageView('/posts/kyoto') // duplicate effect within a second
    vi.advanceTimersByTime(1500)
    tracker.pageView('/journal')
    expect(tracker.pending()).toHaveLength(2)
    vi.advanceTimersByTime(FLUSH_DELAY_MS)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/next/events')
    expect(init).toMatchObject({ credentials: 'same-origin', keepalive: true, method: 'POST' })
    const [first, second] = events()
    expect(first).toMatchObject({ name: 'page_viewed', pageType: 'article', path: '/posts/kyoto', referrer: 'https://www.google.com/', title: 'Kyoto - Site', utm: { medium: 'email', source: 'news' }, v: 1 })
    expect(second).toMatchObject({ pageType: 'page', path: '/journal', previousPath: '/posts/kyoto' })
    expect(second).not.toHaveProperty('referrer')
    expect(first.sessionId).toBe(second.sessionId)
  })

  it('uses location.pathname by default and flushes immediately when the queue is full', () => {
    const tracker = mk(CONFIG, makeEnv())
    tracker.pageView()
    expect(tracker.pending()[0].path).toBe('/posts/kyoto')
    for (let i = 0; i < 9; i++) tracker.pageView(`/p${i}`)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(events()).toHaveLength(10)
  })

  it('keeps a tab session in sessionStorage and rotates it after 30 idle minutes', () => {
    const tracker = mk(CONFIG, makeEnv())
    const id = tracker.sessionId()
    expect(JSON.parse(window.sessionStorage.getItem(SESSION_KEY)!)).toMatchObject({ id })
    expect(mk(CONFIG, makeEnv()).sessionId()).toBe(id)
    vi.advanceTimersByTime(SESSION_IDLE_MS)
    expect(tracker.sessionId()).not.toBe(id)
    expect(document.cookie).toBe('')
  })

  it('keeps the session in memory only in memory mode, or when storage is blocked', () => {
    const tracker = mk({ ...CONFIG, consent: 'memory' }, makeEnv())
    const id = tracker.sessionId()
    expect(tracker.sessionId()).toBe(id)
    expect(window.sessionStorage.getItem(SESSION_KEY)).toBeNull()
    vi.advanceTimersByTime(SESSION_IDLE_MS)
    expect(tracker.sessionId()).not.toBe(id)

    const blocked = makeEnv()
    Object.defineProperty(blocked, 'window', {
      value: new Proxy(window, { get: (t, k) => (k === 'sessionStorage' ? (() => { throw new Error('denied') })() : Reflect.get(t, k)) }),
    })
    const fallback = mk(CONFIG, blocked)
    expect(fallback.sessionId()).toBe(fallback.sessionId())
  })

  it('consent mode sends nothing until granted and forgets queued events when denied', () => {
    const tracker = mk({ ...CONFIG, consent: 'consent' }, makeEnv())
    tracker.pageView('/a')
    vi.advanceTimersByTime(FLUSH_DELAY_MS)
    expect(fetchMock).not.toHaveBeenCalled()
    window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: true }))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(window.sessionStorage.getItem(CONSENT_KEY)).toBe('granted')
    expect(mk({ ...CONFIG, consent: 'consent' }, makeEnv()).sessionId()).toBeTruthy()

    tracker.setConsent(false)
    vi.advanceTimersByTime(1500)
    tracker.pageView('/b')
    vi.advanceTimersByTime(FLUSH_DELAY_MS)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(tracker.pending()).toHaveLength(1)
    window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: false }))
    expect(tracker.pending()).toHaveLength(0)
    // setConsent is a no-op outside consent mode
    mk(CONFIG, makeEnv()).setConsent(false)
    expect(window.sessionStorage.getItem(CONSENT_KEY)).toBe('denied')
  })

  it('does nothing when the visitor opted out (GPC/DNT)', () => {
    for (const nav of [{ globalPrivacyControl: true }, { doNotTrack: '1' }]) {
      const tracker = mk(CONFIG, makeEnv({ navigator: nav }))
      expect(tracker.disabled).toBe(true)
      tracker.pageView('/a')
      const stop = tracker.startArticle(ARTICLE)
      stop()
      tracker.flush(true)
      expect(tracker.pending()).toHaveLength(0)
    }
    expect(fetchMock).not.toHaveBeenCalled()
    expect(beaconMock).not.toHaveBeenCalled()
  })

  it('uses sendBeacon when the page is hidden or unloading, with fetch as fallback', async () => {
    const tracker = mk(CONFIG, makeEnv())
    tracker.pageView('/a')
    setVisibility('hidden')
    expect(beaconMock).toHaveBeenCalledTimes(1)
    expect((beaconMock.mock.calls[0][1] as TestBlob).type).toBe('text/plain;charset=UTF-8')
    setVisibility('visible')
    vi.advanceTimersByTime(1500)
    tracker.pageView('/b')
    beaconMock.mockReturnValueOnce(false)
    window.dispatchEvent(new Event('pagehide'))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(sent.map((s) => s.via)).toEqual(['beacon', 'fetch'])
    expect(events().map((e) => e.path)).toEqual(['/a', '/b'])
  })

  it('falls back between transports and survives blocked ones', () => {
    const noFetch = makeEnv({ window: { fetch: undefined } })
    const tracker = mk(CONFIG, noFetch)
    tracker.pageView('/a')
    tracker.flush(false)
    expect(beaconMock).toHaveBeenCalledTimes(1)
    window.fetch = fetchMock as never

    const throwingBeacon = makeEnv({ navigator: { sendBeacon: () => { throw new Error('blocked') } } })
    const t2 = mk(CONFIG, throwingBeacon)
    t2.pageView('/b')
    t2.flush(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    const nothing = makeEnv({ navigator: { sendBeacon: undefined }, window: { fetch: undefined } })
    const t3 = mk(CONFIG, nothing)
    t3.pageView('/c')
    expect(() => t3.flush(true)).not.toThrow()
    window.fetch = (() => { throw new Error('blocked by extension') }) as never
    const t4 = mk(CONFIG, { ...makeEnv(), window: Object.assign(window, { fetch: () => { throw new Error('x') } }) })
    t4.pageView('/d')
    expect(() => t4.flush(false)).not.toThrow()
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    window.fetch = fetchMock as never
    const t5 = mk(CONFIG, makeEnv())
    t5.pageView('/e')
    expect(() => t5.flush(false)).not.toThrow()
  })

  it('caps the in-memory queue', () => {
    const tracker = mk({ ...CONFIG, consent: 'consent' }, makeEnv())
    for (let i = 0; i < 120; i++) {
      vi.advanceTimersByTime(1001)
      tracker.pageView(`/p${i}`)
    }
    expect(tracker.pending()).toHaveLength(100)
  })
})

describe('article tracking', () => {
  it('records the view, scroll milestones and engaged time (visible, non-idle only)', () => {
    const el = mountArticle(600, 2000) // 10% seen
    const tracker = mk(CONFIG, makeEnv())
    const stop = tracker.startArticle(ARTICLE)
    expect(tracker.pending()[0]).toMatchObject({ article: ARTICLE, name: 'article_viewed', viewId: 'id2' })

    // Scroll to 55%: 25 and 50 milestones, once each.
    el.getBoundingClientRect = () => ({ height: 2000, top: -300 }) as DOMRect
    window.dispatchEvent(new Event('scroll'))
    window.dispatchEvent(new Event('scroll'))
    const depthEvents = () => tracker.pending().filter((e) => e.name === 'article_scroll_depth')
    expect(depthEvents().map((e) => (e as { depth: number }).depth)).toEqual([25, 50])

    // 10 active seconds.
    vi.advanceTimersByTime(10_000)
    // Idle: after 30 s without input nothing more is counted.
    vi.advanceTimersByTime(IDLE_MS + 20_000)
    // Hidden tab: not counted, and engagement is flushed by beacon.
    window.dispatchEvent(new Event('keydown'))
    vi.advanceTimersByTime(5000)
    setVisibility('hidden')
    vi.advanceTimersByTime(20_000)
    setVisibility('visible')
    vi.advanceTimersByTime(3000)
    el.getBoundingClientRect = () => ({ height: 2000, top: -1300 }) as DOMRect
    window.dispatchEvent(new Event('resize'))
    stop()
    stop() // idempotent
    tracker.flush(false)
    const engaged = [...sent.map((s) => JSON.parse(s.body).events).flat(), ...tracker.pending()].filter((e: ClientEvent) => e.name === 'article_engaged')
    expect(engaged.length).toBeGreaterThanOrEqual(1)
    const total = engaged.reduce((acc: number, e: { seconds: number }) => acc + e.seconds, 0)
    // 29 s until idle (30 s without input), 5 s after the keypress, 0 while hidden, 3 s after returning.
    expect(total).toBe(29 + 5 + 3)
    expect(engaged.at(-1)).toMatchObject({ articleId: '7', maxScrollDepth: 100, totalSeconds: 37, viewId: 'id2' })
  })

  it('sends a heartbeat every minute of reading', () => {
    mountArticle(0, 10_000)
    const tracker = mk(CONFIG, makeEnv())
    tracker.startArticle(ARTICLE)
    for (let i = 0; i < HEARTBEAT_SECONDS; i++) {
      window.dispatchEvent(new Event('mousemove'))
      vi.advanceTimersByTime(1000)
    }
    const all = [...sent.flatMap((s) => JSON.parse(s.body).events), ...tracker.pending()]
    expect(all.find((e: ClientEvent) => e.name === 'article_engaged')).toMatchObject({ seconds: HEARTBEAT_SECONDS })
    const before = tracker.pending().length
    tracker.reportEngagement() // nothing new: no extra event
    expect(tracker.pending()).toHaveLength(before)
  })

  it('drops a view torn down immediately (strict-mode remount) and restarts cleanly', () => {
    mountArticle(1000, 1000)
    const tracker = mk(CONFIG, makeEnv())
    const stop = tracker.startArticle(ARTICLE)
    stop()
    expect(tracker.pending()).toHaveLength(0)
    tracker.startArticle(ARTICLE)
    tracker.startArticle({ ...ARTICLE, id: '8' }) // replaces the current view
    expect(tracker.pending().filter((e) => e.name === 'article_viewed').map((e) => (e as { article: ArticleMeta }).article.id)).toEqual(['8'])
  })

  it('throttles scroll measurement with requestAnimationFrame and cancels it on stop', () => {
    const el = mountArticle(1000, 1000)
    const frames: FrameRequestCallback[] = []
    const cancel = vi.fn()
    const tracker = mk(CONFIG, makeEnv({ window: { cancelAnimationFrame: cancel, requestAnimationFrame: (cb: FrameRequestCallback) => frames.push(cb) } }))
    const stop = tracker.startArticle(ARTICLE)
    el.getBoundingClientRect = () => ({ height: 1000, top: 0 }) as DOMRect
    window.dispatchEvent(new Event('scroll'))
    window.dispatchEvent(new Event('scroll'))
    expect(frames).toHaveLength(1)
    frames[0](0)
    expect(tracker.pending().filter((e) => e.name === 'article_scroll_depth')).toHaveLength(3)
    window.dispatchEvent(new Event('scroll'))
    vi.advanceTimersByTime(2000)
    stop()
    expect(cancel).toHaveBeenCalled()
    frames[1]?.(0) // stale frame after stop does nothing
  })

  it('destroy stops the article, flushes and removes listeners', () => {
    mountArticle(0, 100)
    const tracker = mk(CONFIG, makeEnv())
    tracker.startArticle(ARTICLE)
    vi.advanceTimersByTime(2000)
    tracker.destroy()
    expect(beaconMock).toHaveBeenCalled()
    beaconMock.mockClear()
    setVisibility('hidden')
    expect(beaconMock).not.toHaveBeenCalled()
  })

  it('createBrowserTracker uses the real browser environment', () => {
    const tracker = createBrowserTracker(CONFIG)!
    expect(tracker).toBeInstanceOf(Tracker)
    expect(tracker.sessionId()).toMatch(/^[a-z0-9]+$/)
    const original = window.crypto.randomUUID
    Object.defineProperty(window.crypto, 'randomUUID', { configurable: true, value: () => { throw new Error('insecure context') } })
    window.sessionStorage.clear()
    expect(createBrowserTracker(CONFIG)!.sessionId()).toMatch(/^[a-z0-9]+$/)
    Object.defineProperty(window.crypto, 'randomUUID', { configurable: true, value: original })
    tracker.destroy()
  })
})

describe('bridge and components', () => {
  it('queues calls until the tracker exists and lets them be cancelled', () => {
    const ran: string[] = []
    const cancel = withTracker(() => ran.push('cancelled'))
    withTracker(() => ran.push('queued'))
    cancel()
    const tracker = mk(CONFIG, makeEnv())
    setTracker(tracker)
    expect(ran).toEqual(['queued'])
    withTracker(() => ran.push('now'))()
    expect(ran).toEqual(['queued', 'now'])
    expect(getTracker()).toBe(tracker)
    setTracker(null)
    expect(getTracker()).toBeNull()
  })

  it('AnalyticsRoot loads the tracker, records page views per route and cleans up', async () => {
    mountArticle(0, 400)
    const load = async () => ({ createBrowserTracker: (config: TrackerConfig) => mk(config, makeEnv()) })
    setPathname('/posts/kyoto')
    const view = renderClient(
      <>
        <AnalyticsRoot config={CONFIG} load={load} />
        <TrackArticle article={ARTICLE} />
      </>,
    )
    await act(async () => {
      await Promise.resolve()
    })
    const tracker = getTracker()!
    expect(tracker).toBeTruthy()
    expect(tracker.pending().map((e) => e.name)).toEqual(['page_viewed', 'article_viewed', 'article_scroll_depth', 'article_scroll_depth', 'article_scroll_depth', 'article_scroll_depth'])
    expect(typeof window.siteAnalytics?.consent).toBe('function')
    window.siteAnalytics!.consent(true)

    vi.advanceTimersByTime(1500)
    setPathname('/journal')
    view.rerender(<AnalyticsRoot config={CONFIG} load={load} />)
    expect(tracker.pending().some((e) => e.name === 'page_viewed' && e.path === '/journal')).toBe(true)
    view.unmount()
    expect(getTracker()).toBeNull()
    expect(window.siteAnalytics).toBeUndefined()
  })

  it('AnalyticsRoot stays silent when the tracker is disabled, fails to load, or unmounts first', async () => {
    const disabled = async () => ({ createBrowserTracker: (config: TrackerConfig) => mk(config, makeEnv({ navigator: { globalPrivacyControl: true } })) })
    const a = renderClient(<AnalyticsRoot config={CONFIG} load={disabled} />)
    await act(async () => {
      await Promise.resolve()
    })
    expect(getTracker()).toBeNull()
    a.unmount()

    const failing = () => Promise.reject(new Error('chunk blocked'))
    const b = renderClient(<AnalyticsRoot config={CONFIG} load={failing} />)
    await act(async () => {
      await Promise.resolve()
    })
    expect(getTracker()).toBeNull()
    b.unmount()

    let resolve: (value: { createBrowserTracker: () => null }) => void = () => undefined
    const slow = () => new Promise<{ createBrowserTracker: () => null }>((r) => (resolve = r))
    const c = renderClient(<AnalyticsRoot config={CONFIG} load={slow as never} />)
    c.unmount()
    await act(async () => {
      resolve({ createBrowserTracker: () => null })
      await Promise.resolve()
    })
    expect(getTracker()).toBeNull()

    const d = renderClient(<AnalyticsRoot config={CONFIG} load={async () => ({ createBrowserTracker: () => null })} />)
    await act(async () => {
      await Promise.resolve()
    })
    expect(getTracker()).toBeNull()
    d.unmount()
  })

  it('AnalyticsRoot loads the real tracker chunk by default', async () => {
    const view = renderClient(<AnalyticsRoot config={CONFIG} />)
    await vi.waitFor(() => expect(getTracker()).toBeInstanceOf(Tracker))
    view.unmount()
  })

  it('TrackArticle stops its view on unmount, and does nothing without a tracker', () => {
    mountArticle(0, 400)
    const pending = renderClient(<TrackArticle article={ARTICLE} />)
    pending.unmount()
    const tracker = mk(CONFIG, makeEnv())
    setTracker(tracker)
    const view = renderClient(<TrackArticle article={ARTICLE} />)
    expect(tracker.pending().some((e) => e.name === 'article_viewed')).toBe(true)
    vi.advanceTimersByTime(3000)
    view.unmount()
    expect(tracker.pending().some((e) => e.name === 'article_engaged')).toBe(true)
  })
})
