/**
 * Calling Next route handlers and pages directly.
 *
 *   import { callRoute, makeRequest } from '../helpers/routes'
 *   import { GET, POST } from '@/app/(frontend)/next/preview-state/route'
 *
 *   const res = await callRoute(POST, '/next/preview-state', {
 *     method: 'POST', headers: { origin: 'http://localhost:3000' }, json: { siteTitle: 'x' },
 *   })
 *   expect(res.status).toBe(403)
 *   await res.json()
 *
 * For dynamic segments pass `params`: `callRoute(GET, '/x', { params: { slug: 'a' } })` passes
 * `{ params: Promise.resolve({ slug: 'a' }) }` as the second argument, as Next does.
 * Page components: `renderPage(Page, { params, searchParams })` from ./render, or `pageProps()` to
 * call them yourself (`await Page(pageProps({ params: { slug: 'a' } }))`).
 */
import { NextRequest } from 'next/server'

export const TEST_ORIGIN = 'http://localhost:3000'

export type RequestOptions = {
  body?: BodyInit | null
  cookies?: Record<string, string>
  headers?: Record<string, string>
  /** Serialised as the body with `content-type: application/json`. */
  json?: unknown
  method?: string
  params?: Record<string, string | string[]>
}

/** Builds a NextRequest. `url` may be a path (resolved against http://localhost:3000). */
export function makeRequest(url: string, opts: RequestOptions = {}): NextRequest {
  const headers = new Headers(opts.headers)
  let body = opts.body
  if (opts.json !== undefined) {
    body = JSON.stringify(opts.json)
    if (!headers.has('content-type')) headers.set('content-type', 'application/json')
  }
  if (opts.cookies) {
    headers.set('cookie', Object.entries(opts.cookies).map(([k, v]) => `${k}=${v}`).join('; '))
  }
  return new NextRequest(new URL(url, TEST_ORIGIN), {
    body: opts.method === 'GET' || opts.method === 'HEAD' ? undefined : body,
    headers,
    method: opts.method ?? 'GET',
  })
}

type Handler = (req: NextRequest, ctx: { params: Promise<never> }) => Response | Promise<Response>

/** Invokes an exported route handler (GET/POST/...) and returns its Response. */
export async function callRoute(handler: Handler | (() => Response | Promise<Response>), url: string, opts: RequestOptions = {}): Promise<Response> {
  const ctx = { params: Promise.resolve(opts.params ?? {}) } as { params: Promise<never> }
  return (handler as Handler)(makeRequest(url, opts), ctx)
}
