import type { AdCreative, AdPlacement, AdSetting, AdSlotType } from '@/payload-types'

export type AdPageType = 'author' | 'category' | 'date' | 'home' | 'page' | 'post' | 'posts-index' | 'search' | 'tag'

export type AdRegion = 'afterContent' | 'interstitial' | 'sidebar' | 'skin' | 'stickyFooter' | 'top'

/** A placement whose slot type is populated (the loader reads depth 1). */
export type ResolvedPlacement = Omit<AdPlacement, 'slotType'> & { slotType: AdSlotType }

/** What `loadAds()` returns when ads are on. */
export type AdsData = {
  /** Enabled, not-ended custom ads by id (media and poster populated). */
  creatives: Record<string, AdCreative>
  /** `true` when a GPT path is set: Google positions, gpt.js and the Consent Mode bootstrap need it. */
  googleEnabled: boolean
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

/** A media file of a custom ad, as the browser needs it. */
export type CustomAdFile = {
  height?: number
  mimeType: string
  /** Width descriptors from the generated image sizes (images only). */
  srcset?: string
  url: string
  width?: number
}

/** One custom ad in a position's pool (plain JSON: it travels to the browser as a prop). */
export type CustomAdCreative = {
  alt: string
  clickUrl: string
  /** ISO time; not shown from then on. */
  endAt: string | null
  id: string
  label: string
  media: CustomAdFile
  /** Used under 992px when set. */
  mobileMedia?: CustomAdFile
  name: string
  openInNewTab: boolean
  /** Shown before a video plays. */
  poster?: CustomAdFile
  /** ISO time; not shown before. */
  startAt: string | null
  weight: number
}

/** Where a custom ad is shown, for its analytics events and `sizes`. */
export type CustomAdContext = {
  /** In-article slots of one page share a group so they try to show different creatives. */
  group?: string
  immediate: boolean
  placementKey: string
  region: 'afterContent' | 'block' | 'inread' | 'interstitial' | 'sidebar' | 'stickyFooter' | 'top'
  /** `sizes` attribute for images. */
  sizes: string
  slotType: string
}

/** What `withAdsBody` attaches to a custom Ad slot block (including in-article slots) as `adCustom`. */
export type BlockCustomAd = {
  context: Omit<CustomAdContext, 'slotType'>
  draft: boolean
  pool: CustomAdCreative[]
}

/** One position of a post's or page's ad settings (`adOverrides.<position>`). */
export type PositionOverride = {
  /** Ids or documents, depending on the read depth. */
  creatives?: unknown
  mode?: 'custom' | 'default' | 'off' | null
} | null

/** The `adOverrides` group of a post or page (pages have no `inread`). Everything is optional: `default` is the site setting. */
export type AdOverrides = {
  mode?: 'default' | 'off' | null
} & Partial<Record<'afterContent' | 'inread' | 'interstitial' | 'sidebar' | 'stickyFooter' | 'top', PositionOverride>>
