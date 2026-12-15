import type { AdPageType, AdsClientConfig, ConsentState, Targeting } from '../types'
import type { AdsWindow, Googletag, GptSlot, GptSlotRenderEvent } from './gpt'
import { buildInterstitial, type InterstitialHandle } from './interstitial'
import { buildSizeMapping, DESKTOP_MIN_WIDTH, sizesForViewport } from './sizeMapping'

export const BODY_CLASSES = {
  pullup: 'has-pullup-ad-billboard',
  stickyInread: 'has-sticky-inread-ads',
  stickySidebar: 'has-sticky-ad-sidebar',
} as const

type SlotState = {
  adType: string
  count: number
  element: HTMLElement
  id: string
  lastRefresh: number
  /** A non-empty creative has rendered in this slot. */
  rendered: boolean
  slot: GptSlot
  visible: boolean
}

export type MountOptions = {
  pageType: AdPageType
  pathname: string
  targeting: Targeting
}

const REFRESH_DESKTOP_MIN = 1024
const INTERSTITIAL_SEEN_KEY = 'ads:interstitial-seen'

/**
 * Drives GPT for one browser window. `mount` runs on every route (destroy the previous route's slots,
 * set targeting, define every `.googleAds` in the DOM, display); `unmount` tears the route down. The
 * `slotRenderEnded` listener and `enableServices()` happen once per page life.
 */
export class AdManager {
  private servicesEnabled = false
  private listenerAdded = false
  private slots = new Map<string, SlotState>()
  private pageType: AdPageType = 'home'
  private observer: IntersectionObserver | null = null
  private refreshTimer: ReturnType<typeof setInterval> | undefined
  private pullupTimers: Array<ReturnType<typeof setTimeout>> = []
  private consent: ConsentState
  private generation = 0
  private stopMastTracking: (() => void) | null = null
  private interstitial: InterstitialHandle | null = null
  private cancelInterstitialBuild: (() => void) | null = null

  constructor(
    private config: AdsClientConfig,
    private win: AdsWindow = window as AdsWindow,
  ) {
    this.consent = { ...config.consent.defaults }
    this.installConsentApi()
  }

  /** Newer settings (route to route) replace the old ones; the manager itself lives for the page. */
  setConfig(config: AdsClientConfig): void {
    this.config = config
  }

  private get googletag(): Googletag {
    const w = this.win
    w.googletag = w.googletag || { cmd: [] }
    return w.googletag as Googletag
  }

  private run(callback: () => void): void {
    this.googletag.cmd.push(callback)
  }

  /** `true` while the visitor has not granted personalised ads. */
  private nonPersonalized(): boolean {
    // Without Consent Mode there is no consent signal to wait for: ads are personalised.
    if (this.config.consent.mode === 'none') return false
    if (!this.config.consent.nonPersonalizedUntilConsent) return false
    return this.consent.ad_storage !== 'granted' || this.consent.ad_personalization !== 'granted'
  }

  private applyPrivacy(): void {
    this.googletag.pubads().setPrivacySettings({ nonPersonalizedAds: this.nonPersonalized() })
  }

  // ---- route lifecycle ------------------------------------------------------------------------

  mount(options: MountOptions): void {
    const generation = (this.generation += 1)
    this.pageType = options.pageType
    this.setBodyClasses(options.pathname)
    this.trackMastDepth()
    this.run(() => {
      // A newer mount or an unmount already replaced this one.
      if (generation !== this.generation) return
      this.defineAll(options.targeting)
    })
  }

  unmount(): void {
    this.generation += 1
    this.clearBodyClasses()
    this.stopMastTracking?.()
    this.stopMastTracking = null
    this.run(() => this.teardown())
  }

  private teardown(): void {
    this.cancelInterstitialBuild?.()
    this.cancelInterstitialBuild = null
    // A route change closes an open interstitial (scroll, key listeners); its onClose destroys the slot.
    this.interstitial?.close()
    this.interstitial = null
    this.stopRefresh()
    for (const timer of this.pullupTimers) clearTimeout(timer)
    this.pullupTimers = []
    const slots = [...this.slots.values()].map((state) => state.slot)
    this.slots.clear()
    if (slots.length) this.googletag.destroySlots(slots)
  }

  private defineAll(targeting: Targeting): void {
    const gt = this.googletag
    // Defensive: a previous route's slots must be gone before ids are defined again.
    this.teardown()

    const pubads = gt.pubads()
    pubads.clearTargeting()
    for (const [key, value] of Object.entries(targeting)) pubads.setTargeting(key, value)
    this.applyPrivacy()

    if (!this.servicesEnabled) {
      // These two must be set before the first enableServices().
      if (this.config.singleRequest) pubads.enableSingleRequest()
      if (this.config.lazyLoad.enabled) {
        pubads.enableLazyLoad({
          fetchMarginPercent: this.config.lazyLoad.fetchMarginPercent,
          mobileScaling: this.config.lazyLoad.mobileScaling,
          renderMarginPercent: this.config.lazyLoad.renderMarginPercent,
        })
      }
    }
    this.addRenderListener()

    const doc = this.win.document
    const width = this.win.innerWidth
    const defined: SlotState[] = []
    for (const element of Array.from(doc.querySelectorAll<HTMLElement>('.googleAds'))) {
      const id = element.id
      const adType = element.dataset.adtype ?? ''
      const type = this.config.slotTypes[adType]
      if (!id || !type || this.slots.has(id)) continue
      if (type.role === 'interstitial' && this.interstitialSeen()) continue
      const device = element.dataset.device
      if ((device === 'desktop' && width < DESKTOP_MIN_WIDTH) || (device === 'mobile' && width >= DESKTOP_MIN_WIDTH)) continue
      // No size on this device (e.g. the 320x50 banner on desktop): no slot.
      if (sizesForViewport(type, width).length === 0) continue

      const spec = buildSizeMapping(type)
      if (!spec.all.length) continue
      const slot = gt.defineSlot(`/${this.config.gptPath}`, spec.all, id)
      if (!slot) continue
      const builder = gt.sizeMapping()
      for (const [viewport, sizes] of spec.mapping) builder.addSize(viewport, sizes)
      slot.defineSizeMapping(builder.build())
      slot.setCollapseEmptyDiv(true, true)
      if (!type.immediate) slot.setTargeting('loading', 'lazy')
      slot.addService(pubads)

      const state: SlotState = { adType, count: 0, element, id, lastRefresh: Date.now(), rendered: false, slot, visible: false }
      this.slots.set(id, state)
      defined.push(state)
    }

    if (!this.servicesEnabled) {
      gt.enableServices()
      this.servicesEnabled = true
    }
    for (const state of defined) gt.display(state.id)
    this.startRefresh()
  }

  private addRenderListener(): void {
    if (this.listenerAdded) return
    this.listenerAdded = true
    this.googletag.pubads().addEventListener('slotRenderEnded', (event) => this.onRender(event))
  }

  // ---- slotRenderEnded ------------------------------------------------------------------------

  private onRender(event: GptSlotRenderEvent): void {
    const id = event.slot.getSlotElementId()
    const doc = this.win.document
    const element = doc.getElementById(id)
    if (!element) return
    if (event.isEmpty) return
    element.classList.add('gpt-slot-rendered')

    const adType = element.dataset.adtype ?? ''
    const state = this.slots.get(id)
    if (state) {
      state.lastRefresh = Date.now()
      state.rendered = true
    }

    if (adType === 'banner970x250' && doc.body.classList.contains(BODY_CLASSES.pullup)) {
      this.pullupTimers.push(
        setTimeout(() => doc.body.classList.remove(BODY_CLASSES.pullup), this.config.billboardPullup.timeoutMs),
      )
    }

    if (this.config.slotTypes[adType]?.role === 'interstitial') this.showInterstitial(element)
  }

  /** Once per browser session when configured (sessionStorage; storage errors count as "not seen"). */
  private interstitialSeen(): boolean {
    if (!this.config.interstitial.oncePerSession) return false
    try {
      return this.win.sessionStorage.getItem(INTERSTITIAL_SEEN_KEY) === '1'
    } catch {
      return false
    }
  }

  private markInterstitialSeen(): void {
    if (!this.config.interstitial.oncePerSession) return
    try {
      this.win.sessionStorage.setItem(INTERSTITIAL_SEEN_KEY, '1')
    } catch {
      // Storage blocked: the cap cannot be remembered.
    }
  }

  private showInterstitial(element: HTMLElement): void {
    if (this.interstitial || this.cancelInterstitialBuild || this.interstitialSeen()) return
    const iframe = element.querySelector('iframe')
    const build = () => {
      this.cancelInterstitialBuild = null
      // The route may have changed while waiting: never build on a detached element.
      if (!element.isConnected) return
      const handle = buildInterstitial(element, this.config.interstitial, this.win, () => {
        this.interstitial = null
        this.stopCreative(element)
      })
      if (!handle) return
      this.interstitial = handle
      this.markInterstitialSeen()
    }
    if (!iframe) {
      build()
      return
    }
    // The creative may not have loaded yet; show anyway after a grace period.
    const onLoad = () => {
      clearTimeout(fallback)
      build()
    }
    const fallback = setTimeout(onLoad, 3000)
    iframe.addEventListener('load', onLoad, { once: true })
    this.cancelInterstitialBuild = () => {
      clearTimeout(fallback)
      iframe.removeEventListener('load', onLoad)
    }
  }

  /** Stops a closed interstitial's creative (a video with sound must not keep playing hidden). */
  private stopCreative(element: HTMLElement): void {
    const state = this.slots.get(element.id)
    if (state) {
      this.slots.delete(element.id)
      this.run(() => this.googletag.destroySlots([state.slot]))
    }
    element.querySelectorAll('iframe').forEach((frame) => frame.remove())
  }

  // ---- body classes ---------------------------------------------------------------------------

  private setBodyClasses(pathname: string): void {
    const list = this.win.document.body.classList
    list.toggle(BODY_CLASSES.stickySidebar, this.config.stickySidebar)
    list.toggle(BODY_CLASSES.stickyInread, this.config.inreadSticky)
    list.toggle(BODY_CLASSES.pullup, this.config.billboardPullup.paths.includes(pathname))
  }

  private clearBodyClasses(): void {
    this.win.document.body.classList.remove(...Object.values(BODY_CLASSES))
  }

  // ---- sticky header offset -----------------------------------------------------------------------

  /**
   * The sticky rail and sticky in-read slots (ads.css) start at `--mast-depth`. When the theme's header is
   * sticky or fixed (navbar style, admin bar, a scrolled/condensed bar) its height and `top` vary, so they are
   * measured here and set on :root (overriding a theme's static fallback such as ooo's). A header that scrolls
   * away (static/absolute) clears the inline value so the theme's CSS value, or 0, applies.
   */
  private trackMastDepth(): void {
    this.stopMastTracking?.()
    const win = this.win
    const root = win.document.documentElement
    const update = () => {
      const header = win.document.querySelector<HTMLElement>('.site-header')
      const style = header ? win.getComputedStyle(header) : null
      if (!header || !style || (style.position !== 'sticky' && style.position !== 'fixed')) {
        root.style.removeProperty('--mast-depth')
        return
      }
      const top = Number.parseFloat(style.top)
      const depth = Math.ceil(header.getBoundingClientRect().height + (Number.isFinite(top) ? top : 0))
      root.style.setProperty('--mast-depth', `${depth}px`)
    }
    update()
    win.addEventListener('resize', update)
    const header = win.document.querySelector('.site-header')
    const Observer = win.ResizeObserver
    const observer = header && Observer ? new Observer(update) : null
    if (header) observer?.observe(header)
    this.stopMastTracking = () => {
      win.removeEventListener('resize', update)
      observer?.disconnect()
      root.style.removeProperty('--mast-depth')
    }
  }

  // ---- refresh --------------------------------------------------------------------------------

  private canRefresh(state: SlotState): boolean {
    const type = this.config.slotTypes[state.adType]
    if (!type?.refreshable) return false
    // Mobile-only formats (320x50) refresh everywhere; the others on desktop post pages only.
    if (type.desktop.length === 0) return true
    return this.win.innerWidth >= REFRESH_DESKTOP_MIN && this.pageType === 'post'
  }

  private startRefresh(): void {
    const { refresh } = this.config
    if (!refresh.enabled) return
    const eligible = [...this.slots.values()].filter((state) => this.canRefresh(state))
    if (!eligible.length) return

    const Observer = this.win.IntersectionObserver
    if (Observer) {
      this.observer = new Observer(
        (entries) => {
          for (const entry of entries) {
            const state = [...this.slots.values()].find((candidate) => candidate.element === entry.target)
            if (state) state.visible = entry.isIntersecting && entry.intersectionRatio >= 0.5
          }
        },
        { threshold: [0.5] },
      )
      for (const state of eligible) this.observer.observe(state.element)
    }

    this.refreshTimer = setInterval(() => {
      if (this.win.document.hidden) return
      const now = Date.now()
      const due = eligible.filter(
        (state) => state.visible && state.count < refresh.max && now - state.lastRefresh >= refresh.intervalMs,
      )
      if (!due.length) return
      for (const state of due) {
        state.count += 1
        state.lastRefresh = now
      }
      this.googletag.pubads().refresh(due.map((state) => state.slot))
    }, refresh.checkMs)
  }

  private stopRefresh(): void {
    if (this.refreshTimer) clearInterval(this.refreshTimer)
    this.refreshTimer = undefined
    this.observer?.disconnect()
    this.observer = null
  }

  // ---- consent --------------------------------------------------------------------------------

  private installConsentApi(): void {
    // The inline bootstrap installs a queue; replay what a CMP already sent, then go live.
    const queued = this.win.adsConsent?.q ?? []
    this.win.adsConsent = { update: (next) => this.updateConsent(next) }
    for (const next of queued) this.updateConsent(next)
  }

  /** `window.adsConsent.update(...)`: forwards to Consent Mode, flips personalisation and refreshes the slots. */
  updateConsent(next: Partial<ConsentState>): void {
    const before = this.nonPersonalized()
    this.consent = { ...this.consent, ...next }
    const w = this.win
    w.dataLayer = w.dataLayer || []
    const gtag =
      w.gtag ??
      function gtagShim(..._args: unknown[]) {
        // gtag.js reads the `arguments` object itself from the data layer, not an array.
        // eslint-disable-next-line prefer-rest-params
        ;(w.dataLayer as unknown[]).push(arguments)
      }
    gtag('consent', 'update', { ...this.consent })
    this.run(() => {
      this.applyPrivacy()
      // Only a flipped personalisation state changes what a re-request would return, and only slots
      // that already hold an ad need one; the rest will request with the new state anyway.
      if (this.nonPersonalized() === before) return
      const slots = [...this.slots.values()].filter((state) => state.rendered).map((state) => state.slot)
      if (slots.length) this.googletag.pubads().refresh(slots)
    })
  }
}

/** One manager per window. */
export function getAdManager(config: AdsClientConfig, win: AdsWindow = window as AdsWindow): AdManager {
  const holder = win as AdsWindow & { __adManager?: AdManager }
  if (!holder.__adManager) holder.__adManager = new AdManager(config, win)
  else holder.__adManager.setConfig(config)
  return holder.__adManager
}
