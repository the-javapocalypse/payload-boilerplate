/**
 * Embed resolution. Provider HTML from oEmbed is NEVER injected: we only extract the `src` of a
 * single `<iframe>`, check it against the provider's allowlisted iframe host and path, and the
 * renderer rebuilds the iframe itself. Everything else renders as a plain link card.
 */

export type EmbedProvider = {
  /** Hostnames (lower case, no port) whose URLs this provider handles. */
  hosts: string[]
  /** Hosts an iframe `src` may point at, and an optional required path prefix. */
  iframeHosts: string[]
  iframePathPrefix: string
  /** `https://provider/oembed` endpoint taking `url` and `format=json`. */
  endpoint: string
  name: string
  /** Providers whose oEmbed answer is a script/blockquote, not an iframe, are link cards only. */
  linkOnly?: boolean
}

export const EMBED_PROVIDERS: EmbedProvider[] = [
  {
    endpoint: 'https://www.youtube.com/oembed',
    hosts: ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'music.youtube.com'],
    iframeHosts: ['www.youtube.com', 'www.youtube-nocookie.com'],
    iframePathPrefix: '/embed/',
    name: 'YouTube',
  },
  {
    endpoint: 'https://vimeo.com/api/oembed.json',
    hosts: ['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'],
    iframeHosts: ['player.vimeo.com'],
    iframePathPrefix: '/video/',
    name: 'Vimeo',
  },
  {
    endpoint: 'https://open.spotify.com/oembed',
    hosts: ['open.spotify.com', 'spotify.link'],
    iframeHosts: ['open.spotify.com'],
    iframePathPrefix: '/embed',
    name: 'Spotify',
  },
  {
    endpoint: 'https://soundcloud.com/oembed',
    hosts: ['soundcloud.com', 'www.soundcloud.com', 'on.soundcloud.com'],
    iframeHosts: ['w.soundcloud.com'],
    iframePathPrefix: '/player',
    name: 'SoundCloud',
  },
  {
    endpoint: 'https://codepen.io/api/oembed',
    hosts: ['codepen.io', 'www.codepen.io'],
    iframeHosts: ['codepen.io'],
    iframePathPrefix: '/',
    name: 'CodePen',
  },
  {
    // X/Twitter's oEmbed returns a <blockquote> plus a widget script, never an iframe: link card.
    endpoint: 'https://publish.twitter.com/oembed',
    hosts: ['twitter.com', 'www.twitter.com', 'x.com', 'www.x.com'],
    iframeHosts: [],
    iframePathPrefix: '/',
    linkOnly: true,
    name: 'X',
  },
]

/** Parses a user URL; only plain http(s) without credentials passes. */
export function parseHttpUrl(value: string | null | undefined): URL | null {
  if (!value || typeof value !== 'string') return null
  let url: URL
  try {
    url = new URL(value.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  if (url.username || url.password) return null
  return url
}

export function matchProvider(value: string | null | undefined): { provider: EmbedProvider; url: URL } | null {
  const url = parseHttpUrl(value)
  if (!url) return null
  const host = url.hostname.toLowerCase()
  const provider = EMBED_PROVIDERS.find((candidate) => candidate.hosts.includes(host))
  return provider ? { provider, url } : null
}

/**
 * Pulls the `src` out of oEmbed HTML that must contain exactly one `<iframe>` and nothing but
 * (optionally) whitespace around it. Returns a normalised https URL on an allowlisted host/path, or
 * null. Every other attribute, tag, script or text is discarded by construction.
 */
export function extractIframeSrc(
  html: string | null | undefined,
  provider: Pick<EmbedProvider, 'iframeHosts' | 'iframePathPrefix'>,
): string | null {
  if (typeof html !== 'string' || html.length > 5000) return null
  if (/<script/i.test(html)) return null
  const iframes = html.match(/<iframe\b/gi)
  if (!iframes || iframes.length !== 1) return null
  // Nothing but the iframe element itself: no sibling tags or text.
  const whole = html.trim().match(/^<iframe\b([^>]*)>\s*(?:<\/iframe\s*>)?$/i)
  if (!whole) return null
  const srcMatch = whole[1].match(/\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i)
  if (!srcMatch) return null
  const raw = (srcMatch[1] ?? srcMatch[2] ?? '').replace(/&amp;/g, '&').trim()
  let src: URL
  try {
    src = new URL(raw, 'https://invalid.invalid')
  } catch {
    return null
  }
  // Protocol-relative provider URLs ("//player.vimeo.com/...") resolve against the dummy https base.
  if (src.protocol !== 'https:') return null
  if (src.username || src.password) return null
  const host = src.hostname.toLowerCase()
  if (!provider.iframeHosts.includes(host)) return null
  if (!src.pathname.startsWith(provider.iframePathPrefix)) return null
  // YouTube: never use the cookie-setting host.
  if (host === 'www.youtube.com') src.hostname = 'www.youtube-nocookie.com'
  src.hash = ''
  return src.toString()
}

export type ResolvedEmbed =
  | { kind: 'iframe'; height: number | null; providerName: string; src: string; title: string }
  | { kind: 'link'; providerName: string | null; title: string; url: string }

export const ASPECT_RATIOS = { '1:1': '1 / 1', '16:9': '16 / 9', '4:3': '4 / 3' } as const

export function linkFallback(rawUrl: string, providerName: string | null = null, title = ''): ResolvedEmbed | null {
  const url = parseHttpUrl(rawUrl)
  if (!url) return null
  return { kind: 'link', providerName, title: title || url.hostname, url: url.toString() }
}

/** Builds the oEmbed request URL for an allowlisted match. */
export function oembedRequestUrl(provider: EmbedProvider, target: URL): string {
  const endpoint = new URL(provider.endpoint)
  endpoint.searchParams.set('url', target.toString())
  endpoint.searchParams.set('format', 'json')
  endpoint.searchParams.set('maxwidth', '1000')
  return endpoint.toString()
}

type Fetcher = (url: string) => Promise<unknown>

/**
 * Resolves a user URL to an iframe or a link card. `fetchJson` is injected (the cached, timed-out
 * version lives in `src/frontend/embed.ts`); it should throw on network/HTTP failure.
 * Returns null only when the URL is not even a valid http(s) URL.
 */
export async function resolveEmbedWith(rawUrl: string, fetchJson: Fetcher): Promise<ResolvedEmbed | null> {
  const matched = matchProvider(rawUrl)
  if (!matched) return linkFallback(rawUrl)
  const { provider, url } = matched
  if (provider.linkOnly) return linkFallback(url.toString(), provider.name)

  const data = (await fetchJson(oembedRequestUrl(provider, url))) as {
    height?: unknown
    html?: unknown
    title?: unknown
  } | null
  const src = extractIframeSrc(typeof data?.html === 'string' ? data.html : null, provider)
  const title = typeof data?.title === 'string' ? data.title.slice(0, 200) : ''
  if (!src) return linkFallback(url.toString(), provider.name, title)
  const rawHeight = Number(data?.height)
  const height = Number.isFinite(rawHeight) && rawHeight > 0 ? Math.min(Math.max(Math.round(rawHeight), 80), 800) : null
  return { height, kind: 'iframe', providerName: provider.name, src, title: title || `${provider.name} embed` }
}
