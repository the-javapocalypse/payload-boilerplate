// @vitest-environment jsdom
import '../helpers/nextMocks'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MAX_WAITING, resetAdQueue, trackAdEvent, type AdEventInput } from '@/analytics/client/ads'
import { resetBridge, setTracker } from '@/analytics/client/bridge'
import { CONSENT_KEY, Tracker, type TrackerEnv } from '@/analytics/client/tracker'
import type { TrackerConfig } from '@/analytics/config'
import { sanitizeBatch, type ClientEvent } from '@/analytics/events'

const CONFIG: TrackerConfig = { consent: 'cookieless', endpoint: '/next/events', respectDnt: true }
const AD: AdEventInput = { creativeId: 'c1', mediaType: 'image', name: 'ad_impression', placementKey: 'block:b9', region: 'block', slotType: 'banner300x250' }

let sent: { body: string; via: 'beacon' | 'fetch' }[]
let beaconMock: ReturnType<typeof vi.fn>
let fetchMock: ReturnType<typeof vi.fn>
const created: Tracker[] = []

class TestBlob {
  constructor(readonly parts: string[]) {}
}

function events(): ClientEvent[] {
  return sent.flatMap((s) => (JSON.parse(s.body) as { events: ClientEvent[] }).events)
}

function mk(config: TrackerConfig = CONFIG, nav: Record<string, unknown> = {}): Tracker {
  const navigator = Object.create(window.navigator, {
    doNotTrack: { value: null, writable: true },
    sendBeacon: { value: beaconMock, writable: true },
    ...Object.fromEntries(Object.entries(nav).map(([k, v]) => [k, { value: v, writable: true }])),
  }) as Navigator
  ;(window as unknown as { fetch: unknown }).fetch = fetchMock
  let n = 0
  const env: TrackerEnv = { document, navigator, now: () => Date.now(), randomId: () => `id${++n}`, window }
  const tracker = new Tracker(config, env)
  created.push(tracker)
  return tracker
}

beforeEach(() => {
  resetBridge()
  resetAdQueue()
  vi.useFakeTimers({ now: Date.parse('2026-12-10T12:00:00Z') })
  sent = []
  fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
    sent.push({ body: String(init.body), via: 'fetch' })
    return new Response(null, { status: 204 })
  })
  beaconMock = vi.fn((_url: string, blob: TestBlob) => {
    sent.push({ body: blob.parts.join(''), via: 'beacon' })
    return true
  })
  vi.stubGlobal('Blob', TestBlob)
  window.sessionStorage.clear()
  window.history.replaceState({}, '', '/posts/kyoto')
})

afterEach(() => {
  for (const tracker of created.splice(0)) tracker.destroy()
  setTracker(null)
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('trackAdEvent', () => {
  it('is a silent no-op when the tracker is not mounted', () => {
    expect(() => trackAdEvent(AD)).not.toThrow()
    vi.advanceTimersByTime(10_000)
    expect(sent).toEqual([])
  })

  it('queues calls made before the tracker loads and replays them with their time and path', () => {
    trackAdEvent(AD)
    vi.setSystemTime(Date.parse('2026-12-10T12:00:05Z'))
    window.history.replaceState({}, '', '/other')
    const tracker = mk()
    setTracker(tracker)
    expect(tracker.pending()).toHaveLength(1)
    expect(tracker.pending()[0]).toMatchObject({ ...AD, path: '/posts/kyoto', pageType: 'article', ts: '2026-12-10T12:00:00.000Z', v: 1 })
    vi.advanceTimersByTime(2000)
    expect(events()).toHaveLength(1)
  })

  it('sends on the normal batch timer once the tracker exists, with the same base fields as other events', () => {
    const tracker = mk()
    setTracker(tracker)
    trackAdEvent(AD)
    expect(sent).toEqual([])
    vi.advanceTimersByTime(2000)
    const [event] = events()
    expect(event).toMatchObject({ ...AD, pageType: 'article', path: '/posts/kyoto', v: 1 })
    expect((event as { sessionId: string }).sessionId).toBeTruthy()
    // What the tracker sends must pass the server's validation.
    expect(sanitizeBatch({ events: [event] })).toMatchObject({ dropped: 0, ok: true })
  })

  it('flushes a click at once with sendBeacon so a navigation does not lose it', () => {
    const tracker = mk()
    setTracker(tracker)
    trackAdEvent(AD)
    trackAdEvent({ ...AD, name: 'ad_click' })
    expect(beaconMock).toHaveBeenCalledTimes(1)
    expect(sent.every((s) => s.via === 'beacon')).toBe(true)
    expect(events().map((e) => e.name)).toEqual(['ad_impression', 'ad_click'])
    expect(tracker.pending()).toHaveLength(0)
  })

  it('flushes a click queued before the tracker loaded as soon as it loads', () => {
    trackAdEvent({ ...AD, name: 'ad_click' })
    setTracker(mk())
    expect(events().map((e) => e.name)).toEqual(['ad_click'])
    expect(beaconMock).toHaveBeenCalledTimes(1)
  })

  it('other events leave on pagehide via sendBeacon', () => {
    setTracker(mk())
    trackAdEvent({ ...AD, name: 'ad_video_start', mediaType: 'video' })
    window.dispatchEvent(new Event('pagehide'))
    expect(beaconMock).toHaveBeenCalledTimes(1)
    expect(events()[0]).toMatchObject({ mediaType: 'video', name: 'ad_video_start' })
  })

  it('sends nothing for DNT / GPC visitors', () => {
    const tracker = mk(CONFIG, { doNotTrack: '1' })
    expect(tracker.disabled).toBe(true)
    setTracker(tracker)
    trackAdEvent(AD)
    trackAdEvent({ ...AD, name: 'ad_click' })
    vi.advanceTimersByTime(5000)
    expect(sent).toEqual([])
    const gpc = mk({ ...CONFIG, respectDnt: false }, { globalPrivacyControl: true })
    expect(gpc.disabled).toBe(true)
    gpc.trackAd(AD)
    expect(gpc.pending()).toHaveLength(0)
  })

  it('respects consent mode: held until granted, dropped when denied', () => {
    const tracker = mk({ ...CONFIG, consent: 'consent' })
    setTracker(tracker)
    trackAdEvent({ ...AD, name: 'ad_click' })
    vi.advanceTimersByTime(5000)
    expect(sent).toEqual([])
    tracker.setConsent(true)
    expect(events().map((e) => e.name)).toEqual(['ad_click'])

    const denied = mk({ ...CONFIG, consent: 'consent' })
    window.sessionStorage.removeItem(CONSENT_KEY)
    setTracker(denied)
    sent.length = 0
    trackAdEvent(AD)
    denied.setConsent(false)
    expect(denied.pending()).toHaveLength(0)
    vi.advanceTimersByTime(5000)
    expect(sent).toEqual([])
  })

  it('bounds what it holds while no tracker exists, and never throws', () => {
    for (let i = 0; i < MAX_WAITING + 20; i++) trackAdEvent(AD)
    const tracker = mk()
    setTracker(tracker)
    tracker.flush(false)
    expect(events()).toHaveLength(MAX_WAITING)

    resetBridge()
    resetAdQueue()
    const broken = mk()
    broken.trackAd = () => {
      throw new Error('boom')
    }
    setTracker(broken)
    expect(() => trackAdEvent(AD)).not.toThrow()
    resetBridge()
    trackAdEvent(null as never)
    expect(() => setTracker(mk())).not.toThrow()
  })
})
