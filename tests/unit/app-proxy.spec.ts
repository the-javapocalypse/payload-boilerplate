import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { makeRequest } from '../helpers/routes'

type ProxyModule = typeof import('@/proxy')

const MAP = {
  '/old': { status: 301, to: '/new' },
  '/temp': { status: 302, to: 'https://elsewhere.example/landing' },
}

/** Fresh module per test: proxy keeps a module-level cache of the redirect map. */
async function loadProxy(): Promise<ProxyModule> {
  vi.resetModules()
  return import('@/proxy')
}

const json = (value: unknown, init?: ResponseInit) => new Response(JSON.stringify(value), init)

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('proxy security headers', () => {
  it('adds the baseline headers to a pass-through response', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({})))
    const { proxy, SECURITY_HEADERS } = await loadProxy()
    const res = await proxy(makeRequest('/some-page'))
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(res.headers.get(name)).toBe(value)
    expect(res.headers.get('location')).toBeNull()
    expect(SECURITY_HEADERS['Content-Security-Policy']).toBe("frame-ancestors 'self'")
    expect(SECURITY_HEADERS['X-Frame-Options']).toBe('SAMEORIGIN')
  })

  it('matches every path except next static assets', async () => {
    const { config } = await loadProxy()
    const pattern = new RegExp(`^${config.matcher[0]}$`)
    expect(pattern.test('/posts/hello')).toBe(true)
    expect(pattern.test('/admin')).toBe(true)
    expect(pattern.test('/_next/static/chunk.js')).toBe(false)
    expect(pattern.test('/_next/image')).toBe(false)
    expect(pattern.test('/favicon.ico')).toBe(false)
  })
})

describe('proxy redirects', () => {
  it('redirects a matching GET with the rule status, keeping security headers', async () => {
    const fetchMock = vi.fn(async () => json(MAP))
    vi.stubGlobal('fetch', fetchMock)
    const { proxy } = await loadProxy()
    const res = await proxy(makeRequest('/old/?utm=1'))
    expect(res.status).toBe(301)
    expect(res.headers.get('location')).toBe('http://localhost:3000/new')
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')
    expect(fetchMock).toHaveBeenCalledWith('http://localhost:3000/next/redirects', expect.objectContaining({ cache: 'no-store' }))
  })

  it('supports absolute targets and 302', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(MAP)))
    const { proxy } = await loadProxy()
    const res = await proxy(makeRequest('/temp'))
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toBe('https://elsewhere.example/landing')
  })

  it('also redirects HEAD', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(MAP)))
    const { proxy } = await loadProxy()
    expect((await proxy(makeRequest('/old', { method: 'HEAD' }))).status).toBe(301)
  })

  it('never redirects or fetches for non-GET methods or internal paths', async () => {
    const fetchMock = vi.fn(async () => json(MAP))
    vi.stubGlobal('fetch', fetchMock)
    const { proxy } = await loadProxy()
    const post = await proxy(makeRequest('/old', { method: 'POST', body: 'x' }))
    expect(post.status).toBe(200)
    expect(post.headers.get('location')).toBeNull()
    expect(post.headers.get('x-frame-options')).toBe('SAMEORIGIN')
    for (const path of ['/admin/x', '/api/posts', '/next/redirects', '/_next/data/x', '/admin']) {
      const res = await proxy(makeRequest(path))
      expect(res.headers.get('location')).toBeNull()
      expect(res.headers.get('content-security-policy')).toBe("frame-ancestors 'self'")
    }
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('passes through a path with no rule', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(MAP)))
    const { proxy } = await loadProxy()
    const res = await proxy(makeRequest('/unknown'))
    expect(res.headers.get('location')).toBeNull()
  })
})

describe('proxy redirect map cache', () => {
  it('reuses the map within the TTL and refetches after it', async () => {
    const fetchMock = vi.fn(async () => json(MAP))
    vi.stubGlobal('fetch', fetchMock)
    const { proxy } = await loadProxy()
    await proxy(makeRequest('/old'))
    await proxy(makeRequest('/old'))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(5001)
    await proxy(makeRequest('/old'))
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('shares one in-flight fetch between concurrent requests', async () => {
    const fetchMock = vi.fn(async () => json(MAP))
    vi.stubGlobal('fetch', fetchMock)
    const { proxy } = await loadProxy()
    const results = await Promise.all([proxy(makeRequest('/old')), proxy(makeRequest('/old')), proxy(makeRequest('/temp'))])
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(results.map((r) => r.status)).toEqual([301, 301, 302])
  })

  it('fails open when the map endpoint errors, and keeps the last good map on later failures', async () => {
    const fetchMock = vi.fn(async () => new Response('boom', { status: 500 }))
    vi.stubGlobal('fetch', fetchMock)
    const { proxy } = await loadProxy()
    const open = await proxy(makeRequest('/old'))
    expect(open.headers.get('location')).toBeNull()

    // Recovers once the endpoint is healthy again ...
    vi.advanceTimersByTime(5001)
    fetchMock.mockImplementation(async () => json(MAP))
    expect((await proxy(makeRequest('/old'))).status).toBe(301)

    // ... and a later outage reuses the stale map rather than dropping the rules.
    vi.advanceTimersByTime(5001)
    fetchMock.mockImplementation(async () => new Response('boom', { status: 503 }))
    expect((await proxy(makeRequest('/old'))).status).toBe(301)
  })

  it('fails open when fetch itself rejects (timeout, network)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('timeout'))))
    const { proxy } = await loadProxy()
    const res = await proxy(makeRequest('/old'))
    expect(res.headers.get('location')).toBeNull()
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')
  })
})
