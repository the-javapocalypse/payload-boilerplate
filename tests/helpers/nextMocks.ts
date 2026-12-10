/**
 * Next.js module mocks for vitest (node or jsdom). Import this file FIRST in a spec, before
 * anything from `src/` (imports run in order, so the mocks are registered before `src/` loads):
 *
 *   import '../helpers/nextMocks'
 *   import { setDraftMode, resetNextMocks } from '../helpers/nextMocks'
 *   import { Page } from '@/app/(frontend)/page'
 *
 *   beforeEach(resetNextMocks)
 *
 * Mocked modules
 *   next/headers     draftMode(), cookies(), headers(): async like the real ones, backed by the state
 *                    below. Control it with setDraftMode / setCookies / setHeaders.
 *   next/navigation  redirect, permanentRedirect, notFound are the REAL implementations (they throw
 *                    Next's sentinel errors) wrapped in spies; assert with expectRedirect /
 *                    expectNotFound. usePathname / useSearchParams / useRouter read the state set by
 *                    setPathname / setSearchParams; `router` holds the push/replace/refresh spies.
 *   next/cache       unstable_cache is a passthrough (no caching, so tests see fresh data);
 *                    revalidateTag / updateTag / revalidatePath / refresh are spies.
 *   next/link        a plain <a>; next/image a plain <img>.
 *   server-only      an empty module.
 *
 * Call `resetNextMocks()` in `beforeEach` to restore defaults (not draft, no cookies/headers, "/",
 * no search params, cleared spies).
 */
import React from 'react'
import { vi } from 'vitest'

const state = vi.hoisted(() => ({
  cookieWrites: [] as { name: string; value: string }[],
  cookies: new Map<string, string>(),
  draft: false,
  headers: new Headers(),
  pathname: '/',
  searchParams: new URLSearchParams(),
}))

const spies = vi.hoisted(() => ({
  notFound: vi.fn(),
  permanentRedirect: vi.fn(),
  redirect: vi.fn(),
  refresh: vi.fn(),
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  router: {
    back: vi.fn(),
    forward: vi.fn(),
    prefetch: vi.fn(),
    push: vi.fn(),
    refresh: vi.fn(),
    replace: vi.fn(),
  },
  updateTag: vi.fn(),
}))

// ---------------------------------------------------------------------------------------------
// next/headers
// ---------------------------------------------------------------------------------------------
vi.mock('next/headers', () => {
  const cookieStore = () => ({
    delete: (name: string) => {
      state.cookies.delete(name)
    },
    get: (name: string) => (state.cookies.has(name) ? { name, value: state.cookies.get(name)! } : undefined),
    getAll: () => [...state.cookies].map(([name, value]) => ({ name, value })),
    has: (name: string) => state.cookies.has(name),
    set: (name: string, value: string) => {
      state.cookies.set(name, value)
      state.cookieWrites.push({ name, value })
    },
    toString: () => [...state.cookies].map(([k, v]) => `${k}=${v}`).join('; '),
  })
  return {
    cookies: async () => cookieStore(),
    draftMode: async () => ({
      disable: () => {
        state.draft = false
      },
      enable: () => {
        state.draft = true
      },
      isEnabled: state.draft,
    }),
    headers: async () => state.headers,
  }
})

// ---------------------------------------------------------------------------------------------
// next/navigation: real redirect/notFound errors, controllable hooks
// ---------------------------------------------------------------------------------------------
vi.mock('next/navigation', async () => {
  const actual = await vi.importActual<typeof import('next/navigation')>('next/navigation')
  spies.redirect.mockImplementation(actual.redirect)
  spies.permanentRedirect.mockImplementation(actual.permanentRedirect)
  spies.notFound.mockImplementation(actual.notFound)
  return {
    ...actual,
    notFound: spies.notFound,
    permanentRedirect: spies.permanentRedirect,
    redirect: spies.redirect,
    usePathname: () => state.pathname,
    useRouter: () => spies.router,
    useSearchParams: () => state.searchParams,
  }
})

// ---------------------------------------------------------------------------------------------
// next/cache
// ---------------------------------------------------------------------------------------------
vi.mock('next/cache', () => ({
  cacheLife: () => undefined,
  cacheTag: () => undefined,
  refresh: spies.refresh,
  revalidatePath: spies.revalidatePath,
  revalidateTag: spies.revalidateTag,
  unstable_cache: <T extends (...args: never[]) => unknown>(fn: T) => fn,
  unstable_noStore: () => undefined,
  updateTag: spies.updateTag,
}))

// ---------------------------------------------------------------------------------------------
// next/link, next/image, server-only
// ---------------------------------------------------------------------------------------------
vi.mock('next/link', () => ({
  default: React.forwardRef<HTMLAnchorElement, Record<string, unknown>>(function Link(props, ref) {
    const { children, href, legacyBehavior: _l, passHref: _p, prefetch: _pf, replace: _r, scroll: _s, shallow: _sh, ...rest } = props
    const url = typeof href === 'string' ? href : ((href as { pathname?: string } | undefined)?.pathname ?? '')
    return React.createElement('a', { ...rest, href: url, ref }, children as React.ReactNode)
  }),
}))

vi.mock('next/image', () => ({
  default: function Image(props: Record<string, unknown>) {
    const { blurDataURL: _b, fill, loader: _l, placeholder: _p, priority: _pr, quality: _q, unoptimized: _u, ...rest } = props
    return React.createElement('img', { ...rest, 'data-fill': fill ? 'true' : undefined })
  },
}))

vi.mock('server-only', () => ({}))

// ---------------------------------------------------------------------------------------------
// Controls
// ---------------------------------------------------------------------------------------------

/** Turns Next's draft mode on or off for `draftMode()`. */
export function setDraftMode(enabled: boolean): void {
  state.draft = enabled
}

/** Replaces the request cookies (`cookies()` store). */
export function setCookies(values: Record<string, string>): void {
  state.cookies = new Map(Object.entries(values))
}

/** Cookies written through `(await cookies()).set(...)` since the last reset. */
export function cookieWrites(): readonly { name: string; value: string }[] {
  return state.cookieWrites
}

/** Replaces the request headers (`headers()`); names are case-insensitive. */
export function setHeaders(values: Record<string, string>): void {
  state.headers = new Headers(values)
}

/** Sets what `usePathname()` returns. */
export function setPathname(pathname: string): void {
  state.pathname = pathname
}

/** Sets what `useSearchParams()` returns. */
export function setSearchParams(values: Record<string, string> | string): void {
  state.searchParams = new URLSearchParams(values)
}

/** Spies: `nextSpies.revalidateTag`, `.router.push`, `.redirect`, ... */
export const nextSpies = spies

/** Restores defaults and clears every spy. Call in `beforeEach`. */
export function resetNextMocks(): void {
  state.cookieWrites = []
  state.cookies = new Map()
  state.draft = false
  state.headers = new Headers()
  state.pathname = '/'
  state.searchParams = new URLSearchParams()
  for (const spy of [spies.refresh, spies.revalidatePath, spies.revalidateTag, spies.updateTag, ...Object.values(spies.router)]) {
    spy.mockClear()
  }
  for (const spy of [spies.redirect, spies.permanentRedirect, spies.notFound]) spy.mockClear()
}

// ---------------------------------------------------------------------------------------------
// Assertions for the sentinel errors
// ---------------------------------------------------------------------------------------------

type Thunk = (() => unknown) | Promise<unknown>

async function caught(thunk: Thunk): Promise<unknown> {
  try {
    await (typeof thunk === 'function' ? thunk() : thunk)
  } catch (error) {
    return error
  }
  throw new Error('Expected the call to throw, but it returned normally.')
}

/** Parses Next's redirect error digest (`NEXT_REDIRECT;<replace|push>;<url>;<status>;`). */
export function redirectInfo(error: unknown): { permanent: boolean; status: number; type: string; url: string } | null {
  const digest = (error as { digest?: unknown } | null)?.digest
  if (typeof digest !== 'string' || !digest.startsWith('NEXT_REDIRECT;')) return null
  const [, type, url, status] = digest.split(';')
  const code = Number(status || 307)
  return { permanent: code === 308 || code === 301, status: code, type, url }
}

/** Asserts that the function/promise throws a Next redirect to `url`; returns its info. */
export async function expectRedirect(thunk: Thunk, url: string, opts: { permanent?: boolean } = {}) {
  const info = redirectInfo(await caught(thunk))
  if (!info) throw new Error('Expected a Next redirect error.')
  if (info.url !== url) throw new Error(`Expected redirect to ${url}, got ${info.url}`)
  if (opts.permanent !== undefined && info.permanent !== opts.permanent) {
    throw new Error(`Expected permanent=${opts.permanent}, got status ${info.status}`)
  }
  return info
}

/** Asserts that the function/promise throws Next's notFound() error. */
export async function expectNotFound(thunk: Thunk): Promise<void> {
  const digest = ((await caught(thunk)) as { digest?: unknown } | null)?.digest
  if (digest !== 'NEXT_HTTP_ERROR_FALLBACK;404' && digest !== 'NEXT_NOT_FOUND') {
    throw new Error(`Expected a Next notFound() error, got digest ${String(digest)}`)
  }
}
