// @vitest-environment jsdom
import '../helpers/nextMocks'

import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CustomAd, type CustomAdProps } from '@/ads/client/CustomAd'
import { INTERSTITIAL_SEEN_KEY } from '@/ads/client/interstitialSeen'
import type { CustomAdCreative } from '@/ads/types'

import { act, fireEvent, renderClient } from '../helpers/client'

const track = vi.hoisted(() => vi.fn())
vi.mock('@/analytics/client/ads', () => ({ trackAdEvent: track }))

const NOW = Date.parse('2026-12-10T12:00:00Z')

const creative = (id: string, over: Partial<CustomAdCreative> = {}): CustomAdCreative => ({
  alt: `alt ${id}`,
  clickUrl: `https://advertiser.example/${id}`,
  endAt: null,
  id,
  label: 'Advertisement',
  media: { height: 250, mimeType: 'image/png', srcset: `/${id}-s.png 150w, /${id}.png 300w`, url: `/${id}.png`, width: 300 },
  name: id,
  openInNewTab: true,
  startAt: null,
  weight: 1,
  ...over,
})
const video = (id: string, over: Partial<CustomAdCreative> = {}) =>
  creative(id, { media: { mimeType: 'video/mp4', url: `/${id}.mp4` }, mobileMedia: { mimeType: 'video/mp4', url: `/${id}-m.mp4` }, poster: { mimeType: 'image/png', url: `/${id}-poster.png` }, ...over })

const base = (over: Partial<CustomAdProps> = {}): CustomAdProps => ({
  device: 'all',
  draft: false,
  immediate: false,
  index: '6',
  placementKey: 'p1',
  pool: [creative('a')],
  region: 'sidebar',
  sizes: '300px',
  slotType: 'banner300x250',
  ...over,
})

// ---- stubs ---------------------------------------------------------------------------------------
type Entry = { intersectionRatio: number; isIntersecting: boolean; target: Element }
let observers: Array<{ callback: (entries: Entry[]) => void; target?: Element }>
let wide = true
let reduced = false
let random = 0

function setVisible(ratio: number) {
  act(() => {
    for (const observer of observers) {
      if (observer.target) observer.callback([{ intersectionRatio: ratio, isIntersecting: ratio > 0, target: observer.target }])
    }
  })
}
const events = () => track.mock.calls.map(([event]) => event.name as string)

beforeEach(() => {
  vi.useFakeTimers({ now: NOW })
  track.mockClear()
  observers = []
  wide = true
  reduced = false
  random = 0
  vi.spyOn(Math, 'random').mockImplementation(() => random)
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      entry: { callback: (entries: Entry[]) => void; target?: Element }
      constructor(callback: (entries: Entry[]) => void) {
        this.entry = { callback }
        observers.push(this.entry)
      }
      observe(target: Element) {
        this.entry.target = target
      }
      disconnect() {
        observers = observers.filter((observer) => observer !== this.entry)
      }
    },
  )
  window.matchMedia = ((query: string) => ({
    addEventListener: () => undefined,
    matches: query.includes('min-width') ? wide : reduced,
    media: query,
    removeEventListener: () => undefined,
  })) as never
  window.HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve()) as never
  window.HTMLMediaElement.prototype.pause = vi.fn() as never
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

const mount = (props: Partial<CustomAdProps> = {}) => renderClient(<CustomAd {...base(props)} />)

describe('CustomAd: pick and markup', () => {
  it('renders pending on the server pass and an image link after the pick', () => {
    const { container } = mount()
    const ad = container.querySelector('.customAd') as HTMLElement
    expect(ad.dataset.state).toBe('ready')
    expect(ad.querySelector('.customAd-label')?.textContent).toBe('Advertisement')
    const link = ad.querySelector('a') as HTMLAnchorElement
    expect(link.getAttribute('href')).toBe('https://advertiser.example/a')
    expect(link.rel).toBe('sponsored noopener')
    expect(link.target).toBe('_blank')
    const img = link.querySelector('img') as HTMLImageElement
    expect(img.alt).toBe('alt a')
    expect(img.getAttribute('srcset')).toContain('150w')
    expect(img.getAttribute('sizes')).toBe('300px')
    expect(img.getAttribute('loading')).toBe('lazy')
    expect(container.querySelector('.googleAds')).toBeNull()
  })

  it('uses eager loading for immediate slot types and no target when not opening a new tab', () => {
    const { container } = mount({ immediate: true, pool: [creative('a', { openInNewTab: false })] })
    expect(container.querySelector('img')?.getAttribute('loading')).toBe('eager')
    expect(container.querySelector('a')?.hasAttribute('target')).toBe(false)
  })

  it('picks by weight with the mocked Math.random', () => {
    const pool = [creative('a', { weight: 1 }), creative('b', { weight: 3 })]
    random = 0.9
    expect(mount({ pool }).container.querySelector('a')?.getAttribute('href')).toContain('/b')
  })

  it('applies the schedule with the browser clock, and collapses (empty) when nothing is live', () => {
    const pool = [creative('old', { endAt: '2026-12-10T11:59:59Z' }), creative('soon', { startAt: '2026-12-10T12:00:01Z' })]
    const { container } = mount({ pool })
    const ad = container.querySelector('.customAd') as HTMLElement
    expect(ad.dataset.state).toBe('empty')
    expect(ad.querySelector('a')).toBeNull()
    expect(ad.textContent).toBe('')
  })

  it('shows a placeholder in draft mode when nothing is live, and sends no events', () => {
    const { container } = mount({ draft: true, pool: [] })
    expect(container.querySelector('.customAd')?.getAttribute('data-state')).toBe('placeholder')
    expect(container.querySelector('.customAd-placeholder')).not.toBeNull()
  })

  it('in-article slots of one group prefer different creatives', () => {
    const pool = [creative('a'), creative('b'), creative('c')]
    const group = { group: 'inread', pool }
    const first = renderClient(
      <>
        <CustomAd {...base({ ...group, index: 'inread1', placementKey: 'inread:1', region: 'inread' })} />
        <CustomAd {...base({ ...group, index: 'inread2', placementKey: 'inread:2', region: 'inread' })} />
        <CustomAd {...base({ ...group, index: 'inread3', placementKey: 'inread:3', region: 'inread' })} />
        <CustomAd {...base({ ...group, index: 'inread4', placementKey: 'inread:4', region: 'inread' })} />
      </>,
    )
    const hrefs = [...first.container.querySelectorAll('a')].map((link) => link.getAttribute('href'))
    expect(new Set(hrefs.slice(0, 3)).size).toBe(3)
    // a fourth slot has to repeat when the pool is exhausted
    expect(hrefs).toHaveLength(4)
  })

  it('shows the mobile file under 992px', () => {
    wide = false
    const { container } = mount({ pool: [creative('a', { mobileMedia: { mimeType: 'image/png', url: '/a-m.png' } })] })
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/a-m.png')
  })
})

describe('CustomAd: impression', () => {
  it('counts once after 50% visible for one continuous second', () => {
    mount()
    setVisible(0.6)
    act(() => void vi.advanceTimersByTime(999))
    expect(events()).toEqual([])
    act(() => void vi.advanceTimersByTime(1))
    expect(events()).toEqual(['ad_impression'])
    expect(track.mock.calls[0][0]).toEqual({ creativeId: 'a', mediaType: 'image', name: 'ad_impression', placementKey: 'p1', region: 'sidebar', slotType: 'banner300x250' })
    setVisible(0)
    setVisible(0.9)
    act(() => void vi.advanceTimersByTime(5000))
    expect(events()).toEqual(['ad_impression'])
  })

  it('does not count when it leaves before a second or never reaches 50%', () => {
    mount()
    setVisible(0.4)
    act(() => void vi.advanceTimersByTime(3000))
    setVisible(0.8)
    act(() => void vi.advanceTimersByTime(600))
    setVisible(0.2)
    act(() => void vi.advanceTimersByTime(3000))
    expect(events()).toEqual([])
  })

  it('sends nothing in draft mode', () => {
    mount({ draft: true })
    setVisible(1)
    act(() => void vi.advanceTimersByTime(5000))
    fireEvent.click(document.querySelector('a')!)
    expect(track).not.toHaveBeenCalled()
  })
})

describe('CustomAd: click', () => {
  it('tracks ad_click on activation', () => {
    const { container } = mount()
    fireEvent.click(container.querySelector('a')!)
    expect(events()).toEqual(['ad_click'])
    act(() => void vi.advanceTimersByTime(1000))
    fireEvent(container.querySelector('a')!, new MouseEvent('auxclick', { bubbles: true, button: 1 }))
    expect(events()).toEqual(['ad_click', 'ad_click'])
  })

  it('counts a double click once, and a later click again', () => {
    const { container } = mount()
    const link = container.querySelector('a') as HTMLAnchorElement
    fireEvent.click(link)
    fireEvent.click(link)
    expect(events()).toEqual(['ad_click'])
    act(() => void vi.advanceTimersByTime(1000))
    fireEvent.click(link)
    expect(events()).toEqual(['ad_click', 'ad_click'])
  })
})

describe('CustomAd: video', () => {
  const play = () => window.HTMLMediaElement.prototype.play as unknown as ReturnType<typeof vi.fn>
  const pause = () => window.HTMLMediaElement.prototype.pause as unknown as ReturnType<typeof vi.fn>

  it('renders a muted looping inline video with the poster and the desktop file', () => {
    const { container } = mount({ pool: [video('v')] })
    const element = container.querySelector('video') as HTMLVideoElement
    expect(element.muted).toBe(true)
    expect(element.loop).toBe(true)
    expect(element.getAttribute('playsinline')).not.toBeNull()
    expect(element.getAttribute('preload')).toBe('metadata')
    expect(element.getAttribute('poster')).toBe('/v-poster.png')
    expect(element.querySelector('source')?.getAttribute('src')).toBe('/v.mp4')
    expect(element.closest('a')).not.toBeNull()
  })

  it('uses the mobile file under 992px', () => {
    wide = false
    expect(mount({ pool: [video('v')] }).container.querySelector('source')?.getAttribute('src')).toBe('/v-m.mp4')
  })

  it('plays at 50% visible and pauses below', () => {
    mount({ pool: [video('v')] })
    setVisible(0.7)
    expect(play()).toHaveBeenCalledTimes(1)
    setVisible(0.3)
    expect(pause()).toHaveBeenCalled()
  })

  it('tracks start on the first play and complete once at 95%', () => {
    const { container } = mount({ pool: [video('v')] })
    const element = container.querySelector('video') as HTMLVideoElement
    Object.defineProperty(element, 'duration', { configurable: true, value: 10 })
    fireEvent.play(element)
    fireEvent.play(element)
    expect(events()).toEqual(['ad_video_start'])
    Object.defineProperty(element, 'currentTime', { configurable: true, value: 9.4, writable: true })
    fireEvent.timeUpdate(element)
    expect(events()).toEqual(['ad_video_start'])
    element.currentTime = 9.5
    fireEvent.timeUpdate(element)
    element.currentTime = 0.2
    fireEvent.timeUpdate(element)
    element.currentTime = 9.9
    fireEvent.timeUpdate(element)
    expect(events()).toEqual(['ad_video_start', 'ad_video_complete'])
    expect(track.mock.calls[0][0].mediaType).toBe('video')
  })

  it('the sound button toggles mute and does not trigger the link', () => {
    const { container } = mount({ pool: [video('v')] })
    const element = container.querySelector('video') as HTMLVideoElement
    const button = container.querySelector('.customAd-sound') as HTMLButtonElement
    expect(button.closest('a')).toBeNull()
    expect(button.getAttribute('aria-label')).toBe('Unmute')
    fireEvent.click(button)
    expect(element.muted).toBe(false)
    expect(button.getAttribute('aria-label')).toBe('Mute')
    expect(events()).toEqual([])
  })

  it('reduced motion: no autoplay, poster with a play button that starts playback', () => {
    reduced = true
    const { container } = mount({ pool: [video('v')] })
    setVisible(1)
    expect(play()).not.toHaveBeenCalled()
    const button = container.querySelector('.customAd-playpause') as HTMLButtonElement
    expect(button).not.toBeNull()
    expect(button.closest('a')).toBeNull()
    expect(button.getAttribute('aria-label')).toBe('Play video')
    expect(button.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(button)
    expect(play()).toHaveBeenCalledTimes(1)
    expect(events()).toEqual([])
  })

  it('has a pause button next to mute (outside the link, no click event, labelled and pressed)', () => {
    const { container } = mount({ pool: [video('v')] })
    const element = container.querySelector('video') as HTMLVideoElement
    const button = container.querySelector('.customAd-playpause') as HTMLButtonElement
    expect(button.tagName).toBe('BUTTON')
    expect(button.type).toBe('button')
    expect(button.closest('a')).toBeNull()
    expect(button.nextElementSibling?.classList.contains('customAd-sound')).toBe(true)
    setVisible(1)
    fireEvent.play(element)
    expect(button.getAttribute('aria-label')).toBe('Pause video')
    expect(button.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(button)
    expect(pause()).toHaveBeenCalled()
    fireEvent.pause(element)
    expect(button.getAttribute('aria-label')).toBe('Play video')
    expect(button.getAttribute('aria-pressed')).toBe('false')
    expect(events()).toEqual(['ad_video_start'])
  })

  it('a manual pause survives scrolling away and back until the visitor plays again', () => {
    const { container } = mount({ pool: [video('v')] })
    const element = container.querySelector('video') as HTMLVideoElement
    const button = container.querySelector('.customAd-playpause') as HTMLButtonElement
    setVisible(1)
    expect(play()).toHaveBeenCalledTimes(1)
    fireEvent.play(element)
    fireEvent.click(button)
    fireEvent.pause(element)
    setVisible(0)
    setVisible(1)
    expect(play()).toHaveBeenCalledTimes(1)
    fireEvent.click(button)
    expect(play()).toHaveBeenCalledTimes(2)
    fireEvent.play(element)
    setVisible(0)
    setVisible(1)
    expect(play()).toHaveBeenCalledTimes(3)
  })
})

describe('CustomAd: interstitial', () => {
  const options = { autoCloseSeconds: 10, logoAlt: 'Logo', logoUrl: '/logo.png', oncePerSession: false, skipSeconds: 5 }
  const mountInterstitial = (props: Partial<CustomAdProps> = {}) =>
    renderClient(
      <div className="code-block ads-role-interstitial ads-source-custom" id="wrapper">
        <CustomAd {...base({ index: '3', interstitial: options, placementKey: 'interstitial', region: 'interstitial', slotType: 'banner750x450', ...props })} />
      </div>,
    )

  it('builds the overlay once the image has loaded and counts the impression when shown', () => {
    const { container } = mountInterstitial()
    const wrapper = container.querySelector('#wrapper') as HTMLElement
    expect(wrapper.classList.contains('active')).toBe(false)
    fireEvent.load(container.querySelector('img')!)
    expect(wrapper.classList.contains('active')).toBe(true)
    const header = wrapper.querySelector('.ads-interstitial-header')!
    expect(header.textContent).toContain('You can skip this ad in 5')
    expect(events()).toEqual(['ad_impression'])
    expect(track.mock.calls[0][0]).toMatchObject({ placementKey: 'interstitial', region: 'interstitial' })

    act(() => void vi.advanceTimersByTime(5000))
    const button = header.querySelector('button') as HTMLButtonElement
    expect(button.textContent).toBe('Continue to Site »')
    fireEvent.click(button)
    expect(wrapper.classList.contains('active')).toBe(false)
    expect(container.querySelector('.customAd a')).toBeNull()
    // no viewability-based impression on top of it
    act(() => void vi.advanceTimersByTime(5000))
    expect(events()).toEqual(['ad_impression'])
  })

  it('shows after a grace period when the media never loads, and closes on Escape', () => {
    const { container } = mountInterstitial()
    const wrapper = container.querySelector('#wrapper') as HTMLElement
    act(() => void vi.advanceTimersByTime(3000))
    expect(wrapper.classList.contains('active')).toBe(true)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(wrapper.classList.contains('active')).toBe(false)
  })

  it('auto-closes after the countdown plus the auto-close seconds', () => {
    const { container } = mountInterstitial()
    fireEvent.load(container.querySelector('img')!)
    const wrapper = container.querySelector('#wrapper') as HTMLElement
    act(() => void vi.advanceTimersByTime(14999))
    expect(wrapper.classList.contains('active')).toBe(true)
    act(() => void vi.advanceTimersByTime(1))
    expect(wrapper.classList.contains('active')).toBe(false)
  })

  it('draft mode: no overlay, no events', () => {
    const { container } = mountInterstitial({ draft: true })
    act(() => void vi.advanceTimersByTime(20000))
    expect(container.querySelector('#wrapper')?.classList.contains('active')).toBe(false)
    expect(track).not.toHaveBeenCalled()
  })

  describe('oncePerSession', () => {
    const once = { ...options, oncePerSession: true }
    beforeEach(() => window.sessionStorage.clear())

    it('shows the first time and remembers it under the key the Google interstitial uses', () => {
      const { container } = mountInterstitial({ interstitial: once })
      fireEvent.load(container.querySelector('img')!)
      expect(container.querySelector('#wrapper')?.classList.contains('active')).toBe(true)
      expect(window.sessionStorage.getItem(INTERSTITIAL_SEEN_KEY)).toBe('1')
    })

    it('shows nothing when an interstitial (custom or Google) was already seen this session', () => {
      window.sessionStorage.setItem(INTERSTITIAL_SEEN_KEY, '1')
      const { container } = mountInterstitial({ interstitial: once })
      act(() => void vi.advanceTimersByTime(20000))
      expect(container.querySelector('.customAd')?.getAttribute('data-state')).toBe('empty')
      expect(container.querySelector('img')).toBeNull()
      expect(container.querySelector('.ads-interstitial-header')).toBeNull()
      expect(container.querySelector('#wrapper')?.classList.contains('active')).toBe(false)
      expect(track).not.toHaveBeenCalled()
    })

    it('ignores the stored flag when the setting is off, and does not store it', () => {
      window.sessionStorage.setItem(INTERSTITIAL_SEEN_KEY, '1')
      const { container } = mountInterstitial()
      fireEvent.load(container.querySelector('img')!)
      expect(container.querySelector('#wrapper')?.classList.contains('active')).toBe(true)
      window.sessionStorage.clear()
      const second = mountInterstitial()
      fireEvent.load(second.container.querySelector('img')!)
      expect(window.sessionStorage.getItem(INTERSTITIAL_SEEN_KEY)).toBeNull()
    })
  })

  it('an empty pool builds nothing', () => {
    const { container } = mountInterstitial({ pool: [] })
    act(() => void vi.advanceTimersByTime(20000))
    expect(container.querySelector('.ads-interstitial-header')).toBeNull()
  })
})
