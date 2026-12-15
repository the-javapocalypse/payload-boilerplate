import { describe, expect, it } from 'vitest'

import { MEDIA_CACHE_CONTROL, mediaResponseHeaders } from '@/utilities/mediaCache'

describe('mediaResponseHeaders', () => {
  it('adds the cache policy and keeps the other headers (including range headers)', () => {
    const headers = new Headers({ 'Accept-Ranges': 'bytes', 'Content-Range': 'bytes 0-9/100', 'Content-Type': 'video/mp4' })
    const result = mediaResponseHeaders({ headers })
    expect(result.get('cache-control')).toBe(MEDIA_CACHE_CONTROL)
    expect(MEDIA_CACHE_CONTROL).toBe('public, max-age=86400, stale-while-revalidate=604800')
    expect(result.get('content-range')).toBe('bytes 0-9/100')
    expect(result.get('accept-ranges')).toBe('bytes')
    expect(result.get('content-type')).toBe('video/mp4')
  })

  it('keeps an existing Cache-Control and never caches a 416', () => {
    expect(mediaResponseHeaders({ headers: new Headers({ 'Cache-Control': 'no-store' }) }).get('cache-control')).toBe('no-store')
    expect(mediaResponseHeaders({ headers: new Headers({ 'Content-Range': 'bytes */100' }) }).has('cache-control')).toBe(false)
  })
})
