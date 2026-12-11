/**
 * Env-driven analytics settings (no schema). Pure: pass `env` in tests. See docs/analytics.md.
 */

export const CONSENT_MODES = ['cookieless', 'memory', 'consent'] as const
export type ConsentMode = (typeof CONSENT_MODES)[number]

export interface AnalyticsSettings {
  /** Provider ids in order; the first answers queries, all collect. Empty = none. */
  providers: string[]
  /** Render the tracker and accept events. */
  collect: boolean
  consent: ConsentMode
  respectDnt: boolean
}

type Env = Record<string, string | undefined>

const FALSE = /^(0|false|no|off)$/i

export function parseAnalyticsSettings(env: Env = process.env): AnalyticsSettings {
  const providers = (env.ANALYTICS_PROVIDER ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry && entry !== 'none')
  const consentRaw = (env.ANALYTICS_CONSENT ?? '').trim().toLowerCase()
  const consent = (CONSENT_MODES as readonly string[]).includes(consentRaw) ? (consentRaw as ConsentMode) : 'cookieless'
  return {
    collect: providers.length > 0 && !FALSE.test(env.ANALYTICS_COLLECT ?? ''),
    consent,
    providers: [...new Set(providers)],
    respectDnt: !FALSE.test(env.ANALYTICS_RESPECT_DNT ?? ''),
  }
}

/** Settings the browser tracker needs. Contains no secrets. */
export interface TrackerConfig {
  endpoint: string
  consent: ConsentMode
  respectDnt: boolean
}

/** Endpoint path of the first-party collector (src/app/(frontend)/next/events/route.ts). */
export const COLLECT_PATH = '/next/events'

/** Tracker config for the layout, or null when collection is off. */
export function trackerConfig(settings: AnalyticsSettings = parseAnalyticsSettings()): TrackerConfig | null {
  if (!settings.collect) return null
  return { consent: settings.consent, endpoint: COLLECT_PATH, respectDnt: settings.respectDnt }
}
