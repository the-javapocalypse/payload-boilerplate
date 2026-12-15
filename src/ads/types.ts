import type { AdPlacement, AdSetting, AdSlotType } from '@/payload-types'

export type AdPageType = 'author' | 'category' | 'date' | 'home' | 'page' | 'post' | 'posts-index' | 'search' | 'tag'

export type AdRegion = 'afterContent' | 'interstitial' | 'sidebar' | 'skin' | 'stickyFooter' | 'top'

/** A placement whose slot type is populated (the loader reads depth 1). */
export type ResolvedPlacement = Omit<AdPlacement, 'slotType'> & { slotType: AdSlotType }

/** What `loadAds()` returns when ads are on. */
export type AdsData = {
  placements: ResolvedPlacement[]
  settings: AdSetting
  slotTypes: AdSlotType[]
}

/** The GAM key-values sent with every slot request. */
export type Targeting = {
  artid: string
  cat: string
  parent: string
  sect: string
  sub: string
  url: string
}

export type SlotSize = [number, number]

/** Per slot type data the browser needs (no fetching on the client). */
export type ClientSlotType = {
  desktop: SlotSize[]
  immediate: boolean
  mobile: SlotSize[]
  refreshable: boolean
  role: 'inread' | 'interstitial' | 'skin' | 'standard' | 'sticky-footer'
}

export type ConsentValue = 'denied' | 'granted'
export type ConsentState = {
  ad_personalization: ConsentValue
  ad_storage: ConsentValue
  ad_user_data: ConsentValue
  analytics_storage: ConsentValue
}

/** Serializable subset of the ad settings, handed to the client components. */
export type AdsClientConfig = {
  billboardPullup: { paths: string[]; timeoutMs: number }
  consent: { defaults: ConsentState; mode: 'consent-mode-v2' | 'none'; nonPersonalizedUntilConsent: boolean; waitForUpdateMs: number }
  gptPath: string
  inreadSticky: boolean
  interstitial: { autoCloseSeconds: number; logoAlt: string; logoUrl: string; oncePerSession: boolean; skipSeconds: number }
  lazyLoad: { enabled: boolean; fetchMarginPercent: number; mobileScaling: number; renderMarginPercent: number }
  refresh: { checkMs: number; enabled: boolean; intervalMs: number; max: number }
  singleRequest: boolean
  slotTypes: Record<string, ClientSlotType>
  stickySidebar: boolean
}
