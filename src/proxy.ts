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

/**
 * Baseline security headers for every response (public pages, admin, API, uploads). No script CSP:
 * the Payload admin and Next inline scripts make a strict one impractical. `frame-ancestors 'self'`
 * blocks clickjacking while the admin's live-preview iframe (same origin) keeps working.
 */
export const SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy': "frame-ancestors 'self'",
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
}

function withHeaders<T extends NextResponse>(response: T): T {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    // Never clobber a stricter policy a route set itself (e.g. Payload's CSP on uploaded files).
    if (!response.headers.has(name)) response.headers.set(name, value)
  }
  return response
}

/** Paths that must never be redirected by the Redirects collection. */
const isInternal = (pathname: string) => /^\/(admin|api|next|_next)(\/|$)/.test(pathname)

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  if ((request.method !== 'GET' && request.method !== 'HEAD') || isInternal(pathname)) {
    return withHeaders(NextResponse.next())
  }
  const map = await loadMap(request.nextUrl.origin)
  const rule = map[normalizePath(pathname)]
  if (!rule) return withHeaders(NextResponse.next())
  const target = new URL(rule.to, request.nextUrl.origin)
  return withHeaders(NextResponse.redirect(target, rule.status))
}

export const config = {
  // Everything except Next's static assets. Admin, API and uploads get the headers but no redirect lookup.
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
