import { NextResponse, type NextRequest } from 'next/server'

import { normalizePath, type RedirectMap } from '@/utilities/redirects'

/**
 * Applies the Redirects collection at request time. Next 16 runs proxy on the Node.js runtime, but
 * data fetching here is discouraged and `fetch` caching does not apply, so this does NOT touch
 * Payload: it reads a tiny JSON map from /next/redirects (cached there with a tag that the
 * redirects hooks revalidate) and keeps it in memory for a few seconds. Fails open.
 */
const TTL_MS = 5000
let cache: { at: number; map: RedirectMap } | null = null
let inflight: Promise<RedirectMap> | null = null

async function loadMap(origin: string): Promise<RedirectMap> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.map
  inflight ??= fetch(`${origin}/next/redirects`, { cache: 'no-store', signal: AbortSignal.timeout(2000) })
    .then((res) => (res.ok ? (res.json() as Promise<RedirectMap>) : cache?.map ?? {}))
    .catch(() => cache?.map ?? {})
    .then((map) => {
      cache = { at: Date.now(), map }
      return map
    })
    .finally(() => {
      inflight = null
    })
  return inflight
}

export async function proxy(request: NextRequest) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return NextResponse.next()
  const map = await loadMap(request.nextUrl.origin)
  const rule = map[normalizePath(request.nextUrl.pathname)]
  if (!rule) return NextResponse.next()
  const target = new URL(rule.to, request.nextUrl.origin)
  return NextResponse.redirect(target, rule.status)
}

export const config = {
  // Not the admin, the API, Next internals (incl. /next/ routes such as the redirect map) or files.
  matcher: ['/((?!admin(?:/|$)|api(?:/|$)|_next/|next/|.*\\..*).*)'],
}
