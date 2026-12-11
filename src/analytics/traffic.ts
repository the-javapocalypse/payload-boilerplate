/**
 * Server-side enrichment helpers: traffic source classification and a coarse device type. Pure.
 * Definitions: docs/analytics.md, "Traffic sources".
 */
import type { DeviceType, UtmParams } from './events'
import type { TrafficSource } from './types'

/** Host suffixes of search engines. */
const SEARCH_HOSTS = [
  'google.',
  'bing.com',
  'duckduckgo.com',
  'search.yahoo.',
  'yahoo.com',
  'baidu.com',
  'yandex.',
  'ecosia.org',
  'search.brave.com',
  'startpage.com',
  'qwant.com',
  'kagi.com',
  'perplexity.ai',
  'chatgpt.com',
]

const SOCIAL_HOSTS = [
  'facebook.com',
  'fb.com',
  'instagram.com',
  'twitter.com',
  'x.com',
  't.co',
  'linkedin.com',
  'lnkd.in',
  'reddit.com',
  'pinterest.',
  'tiktok.com',
  'youtube.com',
  'youtu.be',
  'threads.net',
  'bsky.app',
  'mastodon.',
  'news.ycombinator.com',
  'whatsapp.com',
  'telegram.org',
  't.me',
]

const EMAIL_HOSTS = ['mail.google.com', 'outlook.live.com', 'outlook.office.com', 'mail.yahoo.com', 'mail.proton.me']

const SEARCH_MEDIUMS = ['cpc', 'ppc', 'paid', 'paidsearch', 'organic', 'search', 'sem']
const SOCIAL_MEDIUMS = ['social', 'social-network', 'social-media', 'sm', 'paid-social', 'paidsocial']
const EMAIL_MEDIUMS = ['email', 'e-mail', 'newsletter', 'mail']

function matches(host: string, patterns: string[]): boolean {
  return patterns.some((pattern) =>
    pattern.endsWith('.')
      ? host.startsWith(pattern) || host.includes(`.${pattern}`)
      : host === pattern || host.endsWith(`.${pattern}`),
  )
}

/** Lower-case host without `www.`, or null for missing/invalid URLs. */
export function referrerHost(referrer: string | undefined | null): string | null {
  if (!referrer) return null
  try {
    const url = new URL(referrer)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    return url.hostname.toLowerCase().replace(/^www\./, '') || null
  } catch {
    return null
  }
}

function hostOnly(origin: string | undefined): string | null {
  return referrerHost(origin)
}

/** Classifies by host only (no UTM). */
export function sourceForHost(host: string): TrafficSource {
  if (matches(host, EMAIL_HOSTS)) return 'email'
  if (matches(host, SEARCH_HOSTS)) return 'search'
  if (matches(host, SOCIAL_HOSTS)) return 'social'
  return 'referral'
}

/**
 * Source of a landing page view. UTM wins (medium, then source); then the referrer host (own site is
 * treated as direct); otherwise direct.
 */
export function classifyTrafficSource(input: {
  ownOrigin?: string
  referrer?: string
  utm?: UtmParams
}): { host: string | null; source: TrafficSource } {
  const host = referrerHost(input.referrer)
  const own = hostOnly(input.ownOrigin)
  const external = host && host !== own ? host : null
  const medium = input.utm?.medium?.toLowerCase()
  const utmSource = input.utm?.source?.toLowerCase()
  if (medium) {
    if (EMAIL_MEDIUMS.includes(medium)) return { host: external, source: 'email' }
    if (SOCIAL_MEDIUMS.includes(medium)) return { host: external, source: 'social' }
    if (SEARCH_MEDIUMS.includes(medium)) return { host: external, source: 'search' }
  }
  if (utmSource) {
    const asHost = utmSource.replace(/^www\./, '')
    if (EMAIL_MEDIUMS.includes(asHost)) return { host: external, source: 'email' }
    if (matches(asHost, SOCIAL_HOSTS) || ['facebook', 'twitter', 'linkedin', 'instagram', 'reddit', 'x', 'bluesky', 'mastodon'].includes(asHost)) {
      return { host: external, source: 'social' }
    }
    if (matches(asHost, SEARCH_HOSTS) || ['google', 'bing', 'duckduckgo'].includes(asHost)) return { host: external, source: 'search' }
    return { host: external, source: 'campaign' }
  }
  if (medium) return { host: external, source: 'campaign' }
  if (!external) return { host: null, source: 'direct' }
  return { host: external, source: sourceForHost(external) }
}

/** Matches crawlers, link previewers and headless browsers. */
export function isBot(userAgent: string): boolean {
  if (!userAgent) return true
  return /bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|phantom|puppeteer|playwright-bot|python-requests|curl\/|wget|httpclient|facebookexternalhit|embedly|quora link/i.test(
    userAgent,
  )
}

export function deviceType(userAgent: string): DeviceType {
  if (/ipad|tablet|kindle|silk|(android(?!.*mobile))/i.test(userAgent)) return 'tablet'
  if (/mobi|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(userAgent)) return 'mobile'
  return 'desktop'
}
