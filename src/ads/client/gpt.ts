import type { ConsentState } from '../types'

/** The slice of the GPT API the ad manager uses (no external typings needed). */
export type GptSlot = {
  addService(service: GptPubAds): GptSlot
  defineSizeMapping(mapping: unknown): GptSlot
  getSlotElementId(): string
  setCollapseEmptyDiv(collapse: boolean, collapseBeforeAdFetch?: boolean): GptSlot
  setTargeting(key: string, value: string | string[]): GptSlot
}

export type GptSlotRenderEvent = { isEmpty: boolean; slot: GptSlot }

export type GptPubAds = {
  addEventListener(type: 'slotRenderEnded', listener: (event: GptSlotRenderEvent) => void): GptPubAds
  clearTargeting(key?: string): GptPubAds
  enableLazyLoad(config?: { fetchMarginPercent?: number; mobileScaling?: number; renderMarginPercent?: number }): void
  enableSingleRequest(): boolean
  refresh(slots?: GptSlot[]): void
  setPrivacySettings(settings: { nonPersonalizedAds?: boolean }): GptPubAds
  setTargeting(key: string, value: string | string[]): GptPubAds
}

export type GptSizeMappingBuilder = {
  addSize(viewport: [number, number], sizes: Array<[number, number]>): GptSizeMappingBuilder
  build(): unknown
}

export type Googletag = {
  cmd: Array<() => void> | { push(callback: () => void): unknown }
  defineSlot(path: string, sizes: Array<[number, number]>, id: string): GptSlot | null
  destroySlots(slots?: GptSlot[]): boolean
  display(id: string): void
  enableServices(): void
  pubads(): GptPubAds
  sizeMapping(): GptSizeMappingBuilder
}

export type AdsWindow = Window & typeof globalThis & {
  adsConsent?: { q?: Array<Partial<ConsentState>>; update: (consent: Partial<ConsentState>) => void }
  dataLayer?: unknown[]
  gtag?: (...args: unknown[]) => void
  googletag?: Googletag | { cmd: Array<() => void> }
}
