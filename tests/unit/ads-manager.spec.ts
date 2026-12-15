// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AdManager, BODY_CLASSES } from '@/ads/client/AdManager'
import type { AdsWindow } from '@/ads/client/gpt'
import { buildSizeMapping, sizesForViewport } from '@/ads/client/sizeMapping'
import type { AdsClientConfig, ClientSlotType, Targeting } from '@/ads/types'

const PATH = '21817151130/esquire_en'

const slotTypes: Record<string, ClientSlotType> = {
  banner970x250: { desktop: [[970, 250]], immediate: true, mobile: [[320, 150]], refreshable: false, role: 'standard' },
  banner320x50: { desktop: [], immediate: true, mobile: [[320, 50]], refreshable: true, role: 'sticky-footer' },
  banner300x250: { desktop: [[300, 250]], immediate: false, mobile: [[300, 250]], refreshable: true, role: 'standard' },
  banner300x600: { desktop: [[300, 600]], immediate: false, mobile: [[300, 600]], refreshable: true, role: 'standard' },
  banner750x450: { desktop: [[750, 450]], immediate: false, mobile: [[320, 480]], refreshable: false, role: 'interstitial' },
}

function config(over: Partial<AdsClientConfig> = {}): AdsClientConfig {
  return {
    billboardPullup: { paths: [], timeoutMs: 5000 },
    consent: {
      defaults: { ad_personalization: 'denied', ad_storage: 'denied', ad_user_data: 'denied', analytics_storage: 'denied' },
      mode: 'consent-mode-v2',
      nonPersonalizedUntilConsent: true,
      waitForUpdateMs: 500,
    },
    gptPath: PATH,
    inreadSticky: false,
    interstitial: { autoCloseSeconds: 10, logoAlt: 'Logo', logoUrl: '/logo.png', oncePerSession: true, skipSeconds: 5 },
    lazyLoad: { enabled: true, fetchMarginPercent: 200, mobileScaling: 2, renderMarginPercent: 0 },
    refresh: { checkMs: 1000, enabled: false, intervalMs: 30000, max: 3 },
    singleRequest: false,
    slotTypes,
    stickySidebar: true,
    ...over,
  }
}

const targeting: Targeting = { artid: '1', cat: 'music', parent: '', sect: 'culture music', sub: '', url: '/posts/a' }

type StubSlot = {
  addService: ReturnType<typeof vi.fn>
  defineSizeMapping: ReturnType<typeof vi.fn>
  getSlotElementId: () => string
  id: string
  setCollapseEmptyDiv: ReturnType<typeof vi.fn>
  setTargeting: ReturnType<typeof vi.fn>
}

/** A googletag stand-in that records every call. Commands run immediately; no network is involved. */
function createGoogletag() {
  const live = new Map<string, StubSlot>()
  const order: string[] = []
  const listeners: Array<(event: { isEmpty: boolean; slot: StubSlot }) => void> = []
  const pubads = {
    addEventListener: vi.fn((_type: string, listener: (typeof listeners)[number]) => {
      listeners.push(listener)
      return pubads
    }),
    clearTargeting: vi.fn(() => {
      order.push('clearTargeting')
      return pubads
    }),
    enableLazyLoad: vi.fn(() => {
      order.push('enableLazyLoad')
    }),
    enableSingleRequest: vi.fn(() => {
      order.push('enableSingleRequest')
      return true
    }),
    refresh: vi.fn(),
    setPrivacySettings: vi.fn(() => pubads),
    setTargeting: vi.fn(() => pubads),
  }
  const googletag = {
    cmd: { push: (callback: () => void) => callback() },
    defineSlot: vi.fn((path: string, sizes: unknown, id: string) => {
      void path
      void sizes
      if (live.has(id)) return null
      const slot: StubSlot = {
        addService: vi.fn(() => slot),
        defineSizeMapping: vi.fn(() => slot),
        getSlotElementId: () => id,
        id,
        setCollapseEmptyDiv: vi.fn(() => slot),
        setTargeting: vi.fn(() => slot),
      }
      live.set(id, slot)
      return slot
    }),
    destroySlots: vi.fn((slots?: StubSlot[]) => {
      for (const slot of slots ?? []) live.delete(slot.id)
      return true
    }),
    display: vi.fn(),
    enableServices: vi.fn(() => {
      order.push('enableServices')
    }),
    pubads: () => pubads,
    sizeMapping: vi.fn(() => {
      const sizes: unknown[] = []
      const builder = {
        addSize: vi.fn((viewport: unknown, list: unknown) => {
          sizes.push([viewport, list])
          return builder
        }),
        build: vi.fn(() => ({ built: sizes })),
      }
      return builder
    }),
  }
  return { googletag, listeners, live, order, pubads }
}

function slotHtml(...entries: Array<{ device?: string; id: string; type: string }>): string {
  return entries
    .map(
      (entry) =>
        `<div class="code-block"><div class="googleAds" id="ad-slot-${entry.id}" data-index="${entry.id}" data-adtype="${entry.type}" data-device="${entry.device ?? 'all'}"></div></div>`,
    )
    .join('')
}

let stub: ReturnType<typeof createGoogletag>
let win: AdsWindow

function setWidth(width: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })
}

function boot(over: Partial<AdsClientConfig> = {}, width = 1280) {
  setWidth(width)
  const manager = new AdManager(config(over), win)
  return manager
}

beforeEach(() => {
  stub = createGoogletag()
  win = window as AdsWindow
  win.googletag = stub.googletag as never
  document.body.className = ''
  document.body.innerHTML = ''
  document.documentElement.style.removeProperty('--mast-depth')
  window.sessionStorage.clear()
  document.body.style.overflow = ''
  delete win.gtag
  win.dataLayer = []
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('size mapping builder', () => {
  it('maps [992,0] desktop, [200,0] mobile, [0,0] desktop and unions the sizes', () => {
    const spec = buildSizeMapping({ desktop: [[970, 250]], mobile: [[320, 150]] })
    expect(spec.all).toEqual([
      [970, 250],
      [320, 150],
    ])
    expect(spec.mapping).toEqual([
      [[992, 0], [[970, 250]]],
      [[200, 0], [[320, 150]]],
      [[0, 0], [[970, 250]]],
    ])
  })

  it('de-duplicates shared sizes and keeps empty device lists as empty mappings', () => {
    const spec = buildSizeMapping({ desktop: [[300, 250]], mobile: [[300, 250]] })
    expect(spec.all).toEqual([[300, 250]])
    expect(buildSizeMapping({ desktop: [], mobile: [[320, 50]] }).mapping[0]).toEqual([[992, 0], []])
  })

  it('picks the sizes for a viewport width', () => {
    const type = { desktop: [[970, 250]] as [number, number][], mobile: [[320, 150]] as [number, number][] }
    expect(sizesForViewport(type, 1280)).toEqual(type.desktop)
    expect(sizesForViewport(type, 992)).toEqual(type.desktop)
    expect(sizesForViewport(type, 991)).toEqual(type.mobile)
    expect(sizesForViewport(type, 200)).toEqual(type.mobile)
    expect(sizesForViewport(type, 150)).toEqual(type.desktop)
  })
})

describe('AdManager: defining slots', () => {
  it('defines every DOM slot with the GPT path, sizes, size mapping, collapse and service', () => {
    document.body.innerHTML = slotHtml({ id: '1', type: 'banner970x250' }, { id: '6', type: 'banner300x250' })
    boot().mount({ pageType: 'post', pathname: '/posts/a', targeting })

    expect(stub.googletag.defineSlot).toHaveBeenCalledTimes(2)
    expect(stub.googletag.defineSlot).toHaveBeenCalledWith(`/${PATH}`, [[970, 250], [320, 150]], 'ad-slot-1')
    expect(stub.googletag.defineSlot).toHaveBeenCalledWith(`/${PATH}`, [[300, 250]], 'ad-slot-6')

    const slot = stub.live.get('ad-slot-1')!
    expect(slot.setCollapseEmptyDiv).toHaveBeenCalledWith(true, true)
    expect(slot.addService).toHaveBeenCalledWith(stub.pubads)
    const builder = stub.googletag.sizeMapping.mock.results[0].value
    expect(builder.addSize.mock.calls).toEqual([
      [[992, 0], [[970, 250]]],
      [[200, 0], [[320, 150]]],
      [[0, 0], [[970, 250]]],
    ])
    expect(slot.defineSizeMapping).toHaveBeenCalledWith({ built: expect.any(Array) })
    expect(stub.googletag.display).toHaveBeenCalledWith('ad-slot-1')
    expect(stub.googletag.display).toHaveBeenCalledWith('ad-slot-6')
  })

  it('sets loading=lazy on every slot except the immediate ones', () => {
    document.body.innerHTML = slotHtml({ id: '1', type: 'banner970x250' }, { id: '6', type: 'banner300x250' })
    boot().mount({ pageType: 'post', pathname: '/', targeting })
    expect(stub.live.get('ad-slot-1')!.setTargeting).not.toHaveBeenCalled()
    expect(stub.live.get('ad-slot-6')!.setTargeting).toHaveBeenCalledWith('loading', 'lazy')
  })

  it('skips slots with no size on this device and unknown ad types', () => {
    document.body.innerHTML = slotHtml({ id: '2', type: 'banner320x50' }, { id: '9', type: 'nope' })
    boot().mount({ pageType: 'post', pathname: '/', targeting })
    expect(stub.googletag.defineSlot).not.toHaveBeenCalled()

    stub = createGoogletag()
    win.googletag = stub.googletag as never
    document.body.innerHTML = slotHtml({ id: '2', type: 'banner320x50' })
    boot({}, 500).mount({ pageType: 'post', pathname: '/', targeting })
    expect(stub.googletag.defineSlot).toHaveBeenCalledWith(`/${PATH}`, [[320, 50]], 'ad-slot-2')
  })

  it('honours data-device', () => {
    document.body.innerHTML = slotHtml(
      { device: 'mobile', id: 'm', type: 'banner300x250' },
      { device: 'desktop', id: 'd', type: 'banner300x600' },
    )
    boot().mount({ pageType: 'post', pathname: '/', targeting })
    expect([...stub.live.keys()]).toEqual(['ad-slot-d'])
  })

  it('never defines the same DOM id twice', () => {
    document.body.innerHTML = slotHtml({ id: '6', type: 'banner300x250' }, { id: '6', type: 'banner300x250' })
    boot().mount({ pageType: 'post', pathname: '/', targeting })
    expect(stub.googletag.defineSlot).toHaveBeenCalledTimes(1)
    expect(stub.googletag.display).toHaveBeenCalledTimes(1)
  })

  it('clears and sets the page targeting before defining', () => {
    document.body.innerHTML = slotHtml({ id: '1', type: 'banner970x250' })
    boot().mount({ pageType: 'post', pathname: '/', targeting })
    expect(stub.pubads.clearTargeting).toHaveBeenCalledTimes(1)
    expect(stub.pubads.setTargeting.mock.calls).toEqual([
      ['artid', '1'],
      ['cat', 'music'],
      ['parent', ''],
      ['sect', 'culture music'],
      ['sub', ''],
      ['url', '/posts/a'],
    ])
    expect(stub.pubads.setPrivacySettings).toHaveBeenCalledWith({ nonPersonalizedAds: true })
  })

  it('enables lazy load and single request before the one enableServices, and enables services once', () => {
    document.body.innerHTML = slotHtml({ id: '1', type: 'banner970x250' })
    const manager = boot({ singleRequest: true })
    manager.mount({ pageType: 'post', pathname: '/a', targeting })
    manager.unmount()
    document.body.innerHTML = slotHtml({ id: '1', type: 'banner970x250' })
    manager.mount({ pageType: 'post', pathname: '/b', targeting })

    expect(stub.order.filter((entry) => entry.startsWith('enable'))).toEqual(['enableSingleRequest', 'enableLazyLoad', 'enableServices'])
    expect(stub.pubads.enableLazyLoad).toHaveBeenCalledWith({ fetchMarginPercent: 200, mobileScaling: 2, renderMarginPercent: 0 })
    expect(stub.googletag.enableServices).toHaveBeenCalledTimes(1)
    expect(stub.pubads.addEventListener).toHaveBeenCalledTimes(1)
  })

  it('skips lazy load and single request when they are off', () => {
    document.body.innerHTML = slotHtml({ id: '1', type: 'banner970x250' })
    boot({ lazyLoad: { enabled: false, fetchMarginPercent: 200, mobileScaling: 2, renderMarginPercent: 0 } }).mount({
      pageType: 'post',
      pathname: '/',
      targeting,
    })
    expect(stub.pubads.enableLazyLoad).not.toHaveBeenCalled()
    expect(stub.pubads.enableSingleRequest).not.toHaveBeenCalled()
  })

  it('queues on googletag.cmd until GPT is there', () => {
    const queued: Array<() => void> = []
    win.googletag = { cmd: { push: (callback: () => void) => queued.push(callback) } } as never
    document.body.innerHTML = slotHtml({ id: '1', type: 'banner970x250' })
    boot().mount({ pageType: 'post', pathname: '/', targeting })
    expect(queued).toHaveLength(1)
    win.googletag = stub.googletag as never
    queued[0]()
    expect(stub.googletag.defineSlot).toHaveBeenCalledTimes(1)
  })
})

describe('AdManager: route changes', () => {
  it('destroys the previous route slots on unmount and defines the new ones with fresh targeting', () => {
    document.body.innerHTML = slotHtml({ id: '1', type: 'banner970x250' }, { id: '6', type: 'banner300x250' })
    const manager = boot()
    manager.mount({ pageType: 'post', pathname: '/posts/a', targeting })
    const first = [...stub.live.values()]
    expect(first).toHaveLength(2)

    manager.unmount()
    expect(stub.googletag.destroySlots).toHaveBeenCalledWith(first)
    expect(stub.live.size).toBe(0)

    document.body.innerHTML = slotHtml({ id: '1', type: 'banner970x250' }, { id: '6', type: 'banner300x250' })
    manager.mount({ pageType: 'home', pathname: '/', targeting: { ...targeting, sect: 'home' } })
    expect(stub.googletag.defineSlot).toHaveBeenCalledTimes(4)
    expect(stub.pubads.clearTargeting).toHaveBeenCalledTimes(2)
    expect(stub.pubads.setTargeting).toHaveBeenCalledWith('sect', 'home')
    expect(stub.live.size).toBe(2)
  })

  it('destroys leftovers when a mount follows a mount without an unmount', () => {
    document.body.innerHTML = slotHtml({ id: '1', type: 'banner970x250' })
    const manager = boot()
    manager.mount({ pageType: 'post', pathname: '/a', targeting })
    manager.mount({ pageType: 'post', pathname: '/b', targeting })
    expect(stub.googletag.destroySlots).toHaveBeenCalledTimes(1)
    expect(stub.googletag.defineSlot).toHaveBeenCalledTimes(2)
  })

  it('ignores a mount that was superseded before GPT loaded', () => {
    const queued: Array<() => void> = []
    win.googletag = { cmd: { push: (callback: () => void) => queued.push(callback) } } as never
    document.body.innerHTML = slotHtml({ id: '1', type: 'banner970x250' })
    const manager = boot()
    manager.mount({ pageType: 'post', pathname: '/a', targeting })
    manager.unmount()
    win.googletag = stub.googletag as never
    for (const callback of queued) callback()
    expect(stub.googletag.defineSlot).not.toHaveBeenCalled()
  })
})

describe('AdManager: body classes', () => {
  it('sets sticky classes from the settings and the pull-up class on listed paths, and removes them on unmount', () => {
    const manager = boot({ billboardPullup: { paths: ['/'], timeoutMs: 5000 }, inreadSticky: true })
    manager.mount({ pageType: 'home', pathname: '/', targeting })
    const classes = document.body.classList
    expect(classes.contains(BODY_CLASSES.stickySidebar)).toBe(true)
    expect(classes.contains(BODY_CLASSES.stickyInread)).toBe(true)
    expect(classes.contains(BODY_CLASSES.pullup)).toBe(true)

    manager.unmount()
    expect(classes.contains(BODY_CLASSES.stickySidebar)).toBe(false)
    expect(classes.contains(BODY_CLASSES.pullup)).toBe(false)

    manager.mount({ pageType: 'post', pathname: '/posts/a', targeting })
    expect(classes.contains(BODY_CLASSES.pullup)).toBe(false)
  })

  it('leaves the classes off when the settings turn them off', () => {
    boot({ stickySidebar: false }).mount({ pageType: 'home', pathname: '/', targeting })
    expect(document.body.classList.contains(BODY_CLASSES.stickySidebar)).toBe(false)
    expect(document.body.classList.contains(BODY_CLASSES.stickyInread)).toBe(false)
  })
})

describe('AdManager: slotRenderEnded', () => {
  it('adds gpt-slot-rendered for a filled slot only', () => {
    document.body.innerHTML = slotHtml({ id: '1', type: 'banner970x250' }, { id: '6', type: 'banner300x250' })
    boot().mount({ pageType: 'post', pathname: '/', targeting })
    expect(stub.listeners).toHaveLength(1)
    stub.listeners[0]({ isEmpty: false, slot: stub.live.get('ad-slot-1')! })
    stub.listeners[0]({ isEmpty: true, slot: stub.live.get('ad-slot-6')! })
    expect(document.getElementById('ad-slot-1')!.classList.contains('gpt-slot-rendered')).toBe(true)
    expect(document.getElementById('ad-slot-6')!.classList.contains('gpt-slot-rendered')).toBe(false)
  })

  it('removes the pull-up class from the billboard page after the timeout', () => {
    vi.useFakeTimers()
    document.body.innerHTML = slotHtml({ id: '1', type: 'banner970x250' })
    boot({ billboardPullup: { paths: ['/'], timeoutMs: 5000 } }).mount({ pageType: 'home', pathname: '/', targeting })
    stub.listeners[0]({ isEmpty: false, slot: stub.live.get('ad-slot-1')! })
    expect(document.body.classList.contains(BODY_CLASSES.pullup)).toBe(true)
    vi.advanceTimersByTime(4999)
    expect(document.body.classList.contains(BODY_CLASSES.pullup)).toBe(true)
    vi.advanceTimersByTime(1)
    expect(document.body.classList.contains(BODY_CLASSES.pullup)).toBe(false)
  })
})

describe('AdManager: interstitial', () => {
  function renderInterstitial() {
    document.body.innerHTML = slotHtml({ id: '3', type: 'banner750x450' })
    const element = document.getElementById('ad-slot-3')!
    const iframe = document.createElement('iframe')
    element.appendChild(iframe)
    return { element, iframe, wrapper: element.closest('.code-block') as HTMLElement }
  }

  it('builds the header with logo, countdown and Continue button once the iframe loads, then closes', () => {
    vi.useFakeTimers()
    const { iframe, wrapper } = renderInterstitial()
    boot().mount({ pageType: 'post', pathname: '/', targeting })
    stub.listeners[0]({ isEmpty: false, slot: stub.live.get('ad-slot-3')! })
    expect(wrapper.classList.contains('active')).toBe(false)

    iframe.dispatchEvent(new Event('load'))
    expect(wrapper.classList.contains('active')).toBe(true)
    const header = wrapper.querySelector('.ads-interstitial-header')!
    expect(wrapper.firstElementChild).toBe(header)
    expect(header.querySelector('img')?.getAttribute('src')).toBe('/logo.png')
    expect(header.querySelector('img')?.getAttribute('alt')).toBe('Logo')
    expect(header.textContent).toContain('You can skip this ad in 5')
    expect(document.body.style.overflow).toBe('hidden')

    vi.advanceTimersByTime(2000)
    expect(header.textContent).toContain('You can skip this ad in 3')
    vi.advanceTimersByTime(3000)
    const button = header.querySelector('button')!
    expect(button.textContent).toBe('Continue to Site »')

    button.click()
    expect(wrapper.classList.contains('active')).toBe(false)
    expect(document.body.style.overflow).toBe('')
  })

  it('closes on Escape and auto-closes after the countdown plus the auto-close seconds', () => {
    vi.useFakeTimers()
    let { iframe, wrapper } = renderInterstitial()
    // Shown twice in one test: the once-per-session cap would suppress the second.
    const manager = boot({ interstitial: { ...config().interstitial, oncePerSession: false } })
    manager.mount({ pageType: 'post', pathname: '/', targeting })
    stub.listeners[0]({ isEmpty: false, slot: stub.live.get('ad-slot-3')! })
    iframe.dispatchEvent(new Event('load'))
    expect(wrapper.classList.contains('active')).toBe(true)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(wrapper.classList.contains('active')).toBe(false)

    manager.unmount()
    ;({ iframe, wrapper } = renderInterstitial())
    manager.mount({ pageType: 'post', pathname: '/b', targeting })
    stub.listeners[0]({ isEmpty: false, slot: stub.live.get('ad-slot-3')! })
    iframe.dispatchEvent(new Event('load'))
    vi.advanceTimersByTime(14999)
    expect(wrapper.classList.contains('active')).toBe(true)
    vi.advanceTimersByTime(1)
    expect(wrapper.classList.contains('active')).toBe(false)
  })

  it('shows the overlay after a grace period when the iframe never reports load', () => {
    vi.useFakeTimers()
    const { wrapper } = renderInterstitial()
    boot().mount({ pageType: 'post', pathname: '/', targeting })
    stub.listeners[0]({ isEmpty: false, slot: stub.live.get('ad-slot-3')! })
    vi.advanceTimersByTime(3000)
    expect(wrapper.classList.contains('active')).toBe(true)
  })

  const showInterstitial = (manager: AdManager) => {
    manager.mount({ pageType: 'post', pathname: '/', targeting })
    stub.listeners[0]({ isEmpty: false, slot: stub.live.get('ad-slot-3')! })
  }

  it('closes an open interstitial on a route change: scroll restored, key listeners removed', () => {
    vi.useFakeTimers()
    const { iframe, wrapper } = renderInterstitial()
    const manager = boot()
    showInterstitial(manager)
    iframe.dispatchEvent(new Event('load'))
    expect(wrapper.classList.contains('active')).toBe(true)
    expect(document.body.style.overflow).toBe('hidden')

    manager.unmount()
    expect(wrapper.classList.contains('active')).toBe(false)
    expect(document.body.style.overflow).toBe('')
    expect(document.body.classList.contains('ads-interstitial-open')).toBe(false)
    expect(wrapper.getAttribute('role')).toBeNull()
    // The auto-close timer was cleared with it: advancing does not throw or reopen anything.
    vi.advanceTimersByTime(60000)
    expect(wrapper.classList.contains('active')).toBe(false)
  })

  it('cancels a pending build (grace timer and iframe load) when the route changes', () => {
    vi.useFakeTimers()
    const { iframe, wrapper } = renderInterstitial()
    const manager = boot()
    showInterstitial(manager)
    manager.unmount()
    iframe.dispatchEvent(new Event('load'))
    vi.advanceTimersByTime(5000)
    expect(wrapper.querySelector('.ads-interstitial-header')).toBeNull()
    expect(wrapper.classList.contains('active')).toBe(false)
  })

  it('never builds on a detached element', () => {
    vi.useFakeTimers()
    const { element, wrapper } = renderInterstitial()
    showInterstitial(boot())
    wrapper.remove()
    vi.advanceTimersByTime(3000)
    expect(element.querySelector('.ads-interstitial-header')).toBeNull()
    expect(wrapper.querySelector('.ads-interstitial-header')).toBeNull()
    expect(document.body.style.overflow).toBe('')
    expect(document.body.classList.contains('ads-interstitial-open')).toBe(false)
  })

  it('shows at most once per session by default', () => {
    vi.useFakeTimers()
    let { iframe, wrapper } = renderInterstitial()
    const manager = boot()
    showInterstitial(manager)
    iframe.dispatchEvent(new Event('load'))
    expect(wrapper.classList.contains('active')).toBe(true)
    expect(window.sessionStorage.getItem('ads:interstitial-seen')).toBe('1')

    manager.unmount()
    ;({ iframe, wrapper } = renderInterstitial())
    manager.mount({ pageType: 'post', pathname: '/', targeting })
    // Not even requested again.
    expect(stub.live.has('ad-slot-3')).toBe(false)
    vi.advanceTimersByTime(5000)
    expect(wrapper.querySelector('.ads-interstitial-header')).toBeNull()
    iframe.dispatchEvent(new Event('load'))
    expect(wrapper.classList.contains('active')).toBe(false)
  })

  it('shows on every page view when once per session is off', () => {
    vi.useFakeTimers()
    const manager = boot({ interstitial: { ...config().interstitial, oncePerSession: false } })
    for (const path of ['/a', '/b']) {
      const { iframe, wrapper } = renderInterstitial()
      manager.mount({ pageType: 'post', pathname: path, targeting })
      stub.listeners[0]({ isEmpty: false, slot: stub.live.get('ad-slot-3')! })
      iframe.dispatchEvent(new Event('load'))
      expect(wrapper.classList.contains('active')).toBe(true)
      manager.unmount()
    }
    expect(window.sessionStorage.getItem('ads:interstitial-seen')).toBeNull()
  })

  it('tolerates sessionStorage errors', () => {
    vi.useFakeTimers()
    const spies = [
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('blocked')
      }),
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('blocked')
      }),
    ]
    try {
      const { iframe, wrapper } = renderInterstitial()
      showInterstitial(boot())
      iframe.dispatchEvent(new Event('load'))
      expect(wrapper.classList.contains('active')).toBe(true)
    } finally {
      for (const spy of spies) spy.mockRestore()
    }
  })

  it('stops the creative on close: the GPT slot is destroyed and the iframe removed', () => {
    vi.useFakeTimers()
    const { element, iframe, wrapper } = renderInterstitial()
    const manager = boot()
    showInterstitial(manager)
    const slot = stub.live.get('ad-slot-3')!
    iframe.dispatchEvent(new Event('load'))
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(wrapper.classList.contains('active')).toBe(false)
    expect(stub.googletag.destroySlots).toHaveBeenCalledWith([slot])
    expect(stub.live.has('ad-slot-3')).toBe(false)
    expect(element.querySelector('iframe')).toBeNull()
  })

  it('does not build for an empty slot', () => {
    const { wrapper } = renderInterstitial()
    boot().mount({ pageType: 'post', pathname: '/', targeting })
    stub.listeners[0]({ isEmpty: true, slot: stub.live.get('ad-slot-3')! })
    expect(wrapper.querySelector('.ads-interstitial-header')).toBeNull()
  })
})

describe('AdManager: refresh', () => {
  let visible: ((entries: Array<{ intersectionRatio: number; isIntersecting: boolean; target: Element }>) => void) | null
  let observed: Element[]

  beforeEach(() => {
    visible = null
    observed = []
    class FakeObserver {
      constructor(callback: NonNullable<typeof visible>) {
        visible = callback
      }
      observe(element: Element) {
        observed.push(element)
      }
      disconnect() {}
    }
    ;(win as unknown as { IntersectionObserver: unknown }).IntersectionObserver = FakeObserver
  })

  const refreshing = (over: Partial<AdsClientConfig['refresh']> = {}) => ({
    refresh: { checkMs: 1000, enabled: true, intervalMs: 30000, max: 2, ...over },
  })
  const show = (id: string, ratio = 1) =>
    visible!([{ intersectionRatio: ratio, isIntersecting: ratio > 0, target: document.getElementById(`ad-slot-${id}`)! }])

  it('does nothing while refresh is off', () => {
    vi.useFakeTimers()
    document.body.innerHTML = slotHtml({ id: '6', type: 'banner300x250' })
    boot().mount({ pageType: 'post', pathname: '/', targeting })
    vi.advanceTimersByTime(120000)
    expect(stub.pubads.refresh).not.toHaveBeenCalled()
    expect(observed).toHaveLength(0)
  })

  it('refreshes a visible refreshable slot every interval and stops at max', () => {
    vi.useFakeTimers()
    document.body.innerHTML = slotHtml({ id: '6', type: 'banner300x250' }, { id: '1', type: 'banner970x250' })
    boot(refreshing()).mount({ pageType: 'post', pathname: '/', targeting })
    expect(observed.map((element) => element.id)).toEqual(['ad-slot-6'])
    show('6')

    vi.advanceTimersByTime(29000)
    expect(stub.pubads.refresh).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1000)
    expect(stub.pubads.refresh).toHaveBeenCalledTimes(1)
    expect(stub.pubads.refresh).toHaveBeenLastCalledWith([stub.live.get('ad-slot-6')])
    vi.advanceTimersByTime(30000)
    expect(stub.pubads.refresh).toHaveBeenCalledTimes(2)
    vi.advanceTimersByTime(120000)
    expect(stub.pubads.refresh).toHaveBeenCalledTimes(2)
  })

  it('needs the slot at least 50% visible', () => {
    vi.useFakeTimers()
    document.body.innerHTML = slotHtml({ id: '6', type: 'banner300x250' })
    boot(refreshing()).mount({ pageType: 'post', pathname: '/', targeting })
    show('6', 0.3)
    vi.advanceTimersByTime(60000)
    expect(stub.pubads.refresh).not.toHaveBeenCalled()
    show('6', 0.5)
    vi.advanceTimersByTime(1000)
    expect(stub.pubads.refresh).toHaveBeenCalledTimes(1)
  })

  it('refreshes 300x250 and 300x600 on desktop post pages only, but 320x50 everywhere', () => {
    vi.useFakeTimers()
    document.body.innerHTML = slotHtml({ id: '6', type: 'banner300x250' }, { id: '2', type: 'banner320x50' })
    boot(refreshing(), 500).mount({ pageType: 'post', pathname: '/', targeting })
    expect(observed.map((element) => element.id)).toEqual(['ad-slot-2'])

    observed = []
    const home = createGoogletag()
    win.googletag = home.googletag as never
    document.body.innerHTML = slotHtml({ id: '6', type: 'banner300x250' })
    boot(refreshing(), 1280).mount({ pageType: 'home', pathname: '/', targeting })
    expect(observed).toHaveLength(0)

    const post = createGoogletag()
    win.googletag = post.googletag as never
    document.body.innerHTML = slotHtml({ id: '6', type: 'banner300x250' })
    boot(refreshing(), 1280).mount({ pageType: 'post', pathname: '/', targeting })
    expect(observed.map((element) => element.id)).toEqual(['ad-slot-6'])
  })

  it('stops the timer when the route is left', () => {
    vi.useFakeTimers()
    document.body.innerHTML = slotHtml({ id: '6', type: 'banner300x250' })
    const manager = boot(refreshing())
    manager.mount({ pageType: 'post', pathname: '/', targeting })
    show('6')
    manager.unmount()
    vi.advanceTimersByTime(120000)
    expect(stub.pubads.refresh).not.toHaveBeenCalled()
  })
})

describe('AdManager: consent', () => {
  it('exposes window.adsConsent.update, which updates Consent Mode, flips personalisation and refreshes rendered slots', () => {
    document.body.innerHTML = slotHtml({ id: '6', type: 'banner300x250' }, { id: '1', type: 'banner970x250' }, { id: '4', type: 'banner300x600' })
    const gtag = vi.fn()
    win.gtag = gtag
    boot().mount({ pageType: 'post', pathname: '/', targeting })
    expect(stub.pubads.setPrivacySettings).toHaveBeenLastCalledWith({ nonPersonalizedAds: true })
    // 6 rendered an ad, 1 came back empty, 4 has not rendered yet: only 6 is re-requested.
    stub.listeners[0]({ isEmpty: false, slot: stub.live.get('ad-slot-6')! })
    stub.listeners[0]({ isEmpty: true, slot: stub.live.get('ad-slot-1')! })

    win.adsConsent!.update({ ad_personalization: 'granted', ad_storage: 'granted' })
    expect(gtag).toHaveBeenCalledWith('consent', 'update', {
      ad_personalization: 'granted',
      ad_storage: 'granted',
      ad_user_data: 'denied',
      analytics_storage: 'denied',
    })
    expect(stub.pubads.setPrivacySettings).toHaveBeenLastCalledWith({ nonPersonalizedAds: false })
    expect(stub.pubads.refresh).toHaveBeenCalledTimes(1)
    expect(stub.pubads.refresh).toHaveBeenCalledWith([stub.live.get('ad-slot-6')])
  })

  it('does not refresh when the personalisation state did not flip, but still applies privacy', () => {
    document.body.innerHTML = slotHtml({ id: '6', type: 'banner300x250' })
    boot().mount({ pageType: 'post', pathname: '/', targeting })
    stub.listeners[0]({ isEmpty: false, slot: stub.live.get('ad-slot-6')! })
    stub.pubads.setPrivacySettings.mockClear()

    // Still denied (only analytics changes, and ad_storage alone is not enough).
    win.adsConsent!.update({ analytics_storage: 'granted' })
    win.adsConsent!.update({ ad_storage: 'granted' })
    expect(stub.pubads.setPrivacySettings).toHaveBeenCalledTimes(2)
    expect(stub.pubads.setPrivacySettings).toHaveBeenLastCalledWith({ nonPersonalizedAds: true })
    expect(stub.pubads.refresh).not.toHaveBeenCalled()

    // Flips to personalised: one refresh. Granting again changes nothing.
    win.adsConsent!.update({ ad_personalization: 'granted' })
    expect(stub.pubads.refresh).toHaveBeenCalledTimes(1)
    win.adsConsent!.update({ ad_personalization: 'granted' })
    expect(stub.pubads.refresh).toHaveBeenCalledTimes(1)

    // Revoking flips back: another refresh of the rendered slot.
    win.adsConsent!.update({ ad_personalization: 'denied' })
    expect(stub.pubads.refresh).toHaveBeenCalledTimes(2)
    expect(stub.pubads.setPrivacySettings).toHaveBeenLastCalledWith({ nonPersonalizedAds: true })
  })

  it('does not refresh when nothing has rendered yet', () => {
    document.body.innerHTML = slotHtml({ id: '6', type: 'banner300x250' })
    boot().mount({ pageType: 'post', pathname: '/', targeting })
    win.adsConsent!.update({ ad_personalization: 'granted', ad_storage: 'granted' })
    expect(stub.pubads.setPrivacySettings).toHaveBeenLastCalledWith({ nonPersonalizedAds: false })
    expect(stub.pubads.refresh).not.toHaveBeenCalled()
  })

  it('falls back to the data layer when there is no gtag', () => {
    boot()
    win.adsConsent!.update({ analytics_storage: 'granted' })
    const [entry] = win.dataLayer as unknown as ArrayLike<unknown>[]
    expect(Array.from(entry)).toEqual(['consent', 'update', expect.objectContaining({ analytics_storage: 'granted' })])
  })

  it('replays consent a CMP queued before the manager started', () => {
    const gtag = vi.fn()
    win.gtag = gtag
    win.adsConsent = { q: [{ ad_storage: 'granted', ad_personalization: 'granted' }], update: vi.fn() } as never
    document.body.innerHTML = slotHtml({ id: '6', type: 'banner300x250' })
    boot().mount({ pageType: 'post', pathname: '/', targeting })
    expect(gtag).toHaveBeenCalledWith('consent', 'update', expect.objectContaining({ ad_storage: 'granted', ad_personalization: 'granted' }))
    expect(stub.pubads.setPrivacySettings).toHaveBeenLastCalledWith({ nonPersonalizedAds: false })
    expect((win.adsConsent as { q?: unknown }).q).toBeUndefined()
  })

  it('ignores nonPersonalizedUntilConsent when consent mode is none', () => {
    document.body.innerHTML = slotHtml({ id: '6', type: 'banner300x250' })
    boot({ consent: { ...config().consent, mode: 'none', nonPersonalizedUntilConsent: true } }).mount({ pageType: 'post', pathname: '/', targeting })
    expect(stub.pubads.setPrivacySettings).toHaveBeenCalledWith({ nonPersonalizedAds: false })
  })

  it('serves personalised ads from the start when personalisation is not withheld', () => {
    document.body.innerHTML = slotHtml({ id: '6', type: 'banner300x250' })
    boot({ consent: { ...config().consent, nonPersonalizedUntilConsent: false } }).mount({ pageType: 'post', pathname: '/', targeting })
    expect(stub.pubads.setPrivacySettings).toHaveBeenCalledWith({ nonPersonalizedAds: false })
  })
})

describe('AdManager: sticky header offset (--mast-depth)', () => {
  const header = (position: string, top: string, height: number) => {
    document.body.innerHTML = `<header class="site-header" style="position:${position};top:${top}"></header>` + slotHtml({ id: '6', type: 'banner300x250' })
    const element = document.querySelector('.site-header') as HTMLElement
    element.getBoundingClientRect = () => ({ height }) as DOMRect
    return element
  }
  const depth = () => document.documentElement.style.getPropertyValue('--mast-depth')

  it('sets the header height plus its top offset when the header is sticky', () => {
    header('sticky', '32px', 88)
    boot().mount({ pageType: 'post', pathname: '/', targeting })
    expect(depth()).toBe('120px')
  })

  it('handles a fixed header and follows resizes', () => {
    const element = header('fixed', '0px', 100)
    const observers: Array<() => void> = []
    ;(win as unknown as { ResizeObserver: unknown }).ResizeObserver = class {
      constructor(callback: () => void) {
        observers.push(callback)
      }
      observe() {}
      disconnect() {}
    }
    try {
      boot().mount({ pageType: 'post', pathname: '/', targeting })
      expect(depth()).toBe('100px')
      element.getBoundingClientRect = () => ({ height: 70 }) as DOMRect
      observers[0]()
      expect(depth()).toBe('70px')
    } finally {
      delete (win as unknown as { ResizeObserver?: unknown }).ResizeObserver
    }
  })

  it('leaves it unset for a header that scrolls away, and clears it on unmount', () => {
    header('static', 'auto', 88)
    const manager = boot()
    manager.mount({ pageType: 'post', pathname: '/', targeting })
    expect(depth()).toBe('')

    header('sticky', '0px', 60)
    manager.mount({ pageType: 'post', pathname: '/', targeting })
    expect(depth()).toBe('60px')
    manager.unmount()
    expect(depth()).toBe('')
  })
})
