import type { AdSetting, AdSlotType, Media } from '@/payload-types'

import type { AdsClientConfig, ClientSlotType, ConsentState, ConsentValue, SlotSize } from './types'

const sizes = (list: AdSlotType['desktopSizes']): SlotSize[] =>
  (list ?? [])
    .filter((size) => size.width > 0 && size.height > 0)
    .map((size): SlotSize => [size.width, size.height])

export const clientSlotType = (type: AdSlotType): ClientSlotType => ({
  desktop: sizes(type.desktopSizes),
  immediate: type.immediate === true,
  mobile: sizes(type.mobileSizes),
  refreshable: type.refreshable === true,
  role: type.role ?? 'standard',
})

const consentValue = (value: unknown): ConsentValue => (value === 'granted' ? 'granted' : 'denied')

export function consentDefaults(settings: AdSetting): ConsentState {
  const consent = settings.consent
  return {
    ad_personalization: consentValue(consent?.defaultAdPersonalization),
    ad_storage: consentValue(consent?.defaultAdStorage),
    ad_user_data: consentValue(consent?.defaultAdUserData),
    analytics_storage: consentValue(consent?.defaultAnalyticsStorage),
  }
}

/** One path per line, normalised to a leading slash. */
export function parsePaths(value: string | null | undefined): string[] {
  return String(value ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => (line.startsWith('/') ? line : `/${line}`))
}

const mediaUrl = (media: unknown): string =>
  media && typeof media === 'object' && typeof (media as Media).url === 'string' ? ((media as Media).url as string) : ''

export function toClientConfig(settings: AdSetting, slotTypes: AdSlotType[]): AdsClientConfig {
  const lazy = settings.lazyLoad
  const refresh = settings.refresh
  const interstitial = settings.interstitial
  const types: Record<string, ClientSlotType> = {}
  for (const type of slotTypes) types[type.name] = clientSlotType(type)

  return {
    billboardPullup: { paths: parsePaths(settings.billboardPullup?.paths), timeoutMs: settings.billboardPullup?.timeoutMs ?? 5000 },
    consent: {
      defaults: consentDefaults(settings),
      mode: settings.consent?.mode === 'none' ? 'none' : 'consent-mode-v2',
      nonPersonalizedUntilConsent: settings.consent?.nonPersonalizedUntilConsent !== false,
      waitForUpdateMs: settings.consent?.waitForUpdateMs ?? 500,
    },
    gptPath: String(settings.gptPath ?? '').trim().replace(/^\/+/, ''),
    inreadSticky: settings.inread?.sticky === true,
    interstitial: {
      autoCloseSeconds: interstitial?.autoCloseSeconds ?? 10,
      logoAlt: interstitial?.logoAlt ?? '',
      logoUrl: mediaUrl(interstitial?.logo),
      oncePerSession: interstitial?.oncePerSession !== false,
      skipSeconds: interstitial?.skipSeconds ?? 5,
    },
    lazyLoad: {
      enabled: lazy?.enabled !== false,
      fetchMarginPercent: lazy?.fetchMarginPercent ?? 200,
      mobileScaling: lazy?.mobileScaling ?? 2,
      renderMarginPercent: lazy?.renderMarginPercent ?? 0,
    },
    refresh: {
      checkMs: refresh?.checkMs ?? 1000,
      enabled: refresh?.enabled === true,
      intervalMs: refresh?.intervalMs ?? 30000,
      max: refresh?.max ?? 3,
    },
    singleRequest: settings.enableSingleRequest === true,
    slotTypes: types,
    stickySidebar: settings.stickySidebar !== false,
  }
}

const SAFE_NAME = /^[A-Za-z0-9_-]+$/
const SAFE_COLOR = /^[#a-zA-Z0-9(),.%\s-]{1,40}$/

/**
 * CSS the server derives from settings: reserved space (CLS) per slot type from its min sizes, and the
 * interstitial header colours. Only validated values reach the stylesheet.
 */
export function slotSizeCss(slotTypes: AdSlotType[], settings?: AdSetting): string {
  const desktop: string[] = []
  const mobile: string[] = []
  const rule = (name: string, width: number | null | undefined, height: number | null | undefined) => {
    const parts = [width ? `min-width:${width}px` : '', height ? `min-height:${height}px` : ''].filter(Boolean)
    // Custom ads reserve the same box until the browser has picked (or dropped) a creative.
    return parts.length
      ? `.customAd[data-adtype="${name}"][data-state="pending"],.googleAds[data-adtype="${name}"].gpt-slot-rendered{${parts.join(';')}}`
      : ''
  }
  for (const type of slotTypes) {
    if (!SAFE_NAME.test(type.name)) continue
    const wide = rule(type.name, type.minWidth, type.minHeight)
    const narrow = rule(type.name, type.mobileMinWidth, type.mobileMinHeight)
    if (wide) desktop.push(wide)
    if (narrow) mobile.push(narrow)
  }
  const colour = (value: string | null | undefined, fallback: string) => (value && SAFE_COLOR.test(value) ? value : fallback)
  const vars = `:root{--interstitial-header-bg:${colour(settings?.interstitial?.headerBackground, '#ffd300')};--interstitial-header-text:${colour(settings?.interstitial?.headerText, '#111111')}}`
  // Desktop values first, then narrow viewports override them (Esquire breakpoint: 991px).
  return [vars, ...desktop, mobile.length ? `@media (max-width:991px){${mobile.join('')}}` : ''].filter(Boolean).join('\n')
}
