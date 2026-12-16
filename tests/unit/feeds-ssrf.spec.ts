import http from 'node:http'
import type { AddressInfo } from 'node:net'
import zlib from 'node:zlib'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createSafeFetch, FetchError, isBlockedAddress, safeFetch } from '@/feeds/safeFetch'

describe('isBlockedAddress', () => {
  it.each([
    '0.0.0.0',
    '10.1.2.3',
    '100.64.0.1',
    '100.127.255.255',
    '127.0.0.1',
    '127.255.255.254',
    '169.254.169.254',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '198.18.0.1',
    '224.0.0.1',
    '239.255.255.255',
    '255.255.255.255',
    '::',
    '::1',
    'fc00::1',
    'fd12:3456::1',
    'fe80::1',
    'fe80::1%eth0',
    'ff02::1',
    '::ffff:127.0.0.1',
    '::ffff:10.0.0.1',
    '::ffff:169.254.169.254',
    '::ffff:7f00:1',
    '[::1]',
    '64:ff9b::7f00:1',
    '2002:7f00:1::',
    'not-an-ip',
  ])('blocks %s', (address) => {
    expect(isBlockedAddress(address)).toBe(true)
  })

  it.each(['8.8.8.8', '1.1.1.1', '93.184.216.34', '172.15.0.1', '172.32.0.1', '100.63.255.255', '::ffff:8.8.8.8', '2606:4700:4700::1111', '2a00:1450:4001:81b::200e'])(
    'allows public %s',
    (address) => {
      expect(isBlockedAddress(address)).toBe(false)
    },
  )
})

describe('safeFetch guard (no network needed)', () => {
  const opts = { maxBytes: 1000 }
  it.each([
    'http://127.0.0.1/feed',
    'http://localhost/feed',
    'http://[::1]/feed',
    'http://[::ffff:127.0.0.1]/feed',
    'http://169.254.169.254/latest/meta-data/',
    'http://10.0.0.5/',
    'http://2130706433/', // decimal form of 127.0.0.1
    'http://0x7f.0.0.1/',
    'http://0.0.0.0/',
  ])('blocks %s', async (url) => {
    await expect(safeFetch(url, opts)).rejects.toMatchObject({ code: 'blocked' })
  })

  it('rejects non-http schemes, credentials, odd ports and garbage', async () => {
    await expect(safeFetch('file:///etc/passwd', opts)).rejects.toMatchObject({ code: 'invalid-url' })
    await expect(safeFetch('ftp://example.com/x', opts)).rejects.toMatchObject({ code: 'invalid-url' })
    await expect(safeFetch('http://user:pw@example.com/', opts)).rejects.toMatchObject({ code: 'invalid-url' })
    await expect(safeFetch('http://example.com:8080/', opts)).rejects.toMatchObject({ code: 'blocked' })
    await expect(safeFetch('nonsense', opts)).rejects.toBeInstanceOf(FetchError)
  })
})

describe('safeFetch against a local server', () => {
  let server: http.Server
  let base: string
  const hits: string[] = []

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      const url = req.url ?? '/'
      hits.push(url)
      if (url === '/ok') {
        res.setHeader('content-type', 'application/rss+xml')
        return void res.end('<rss/>')
      }
      if (url === '/gzip') {
        res.setHeader('content-type', 'text/xml')
        res.setHeader('content-encoding', 'gzip')
        return void res.end(zlib.gzipSync('<rss>zipped</rss>'))
      }
      if (url === '/bomb') {
        res.setHeader('content-type', 'text/xml')
        res.setHeader('content-encoding', 'gzip')
        return void res.end(zlib.gzipSync(Buffer.alloc(5_000_000, 0x61)))
      }
      if (url === '/big') {
        res.setHeader('content-type', 'text/xml')
        return void res.end(Buffer.alloc(50_000, 0x61))
      }
      if (url === '/big-chunked') {
        res.setHeader('content-type', 'text/xml')
        res.write(Buffer.alloc(40_000, 0x61))
        return void setTimeout(() => res.end(Buffer.alloc(40_000, 0x61)), 20)
      }
      if (url === '/hang') return // never answers
      if (url === '/404') {
        res.statusCode = 404
        return void res.end('no')
      }
      if (url === '/html') {
        res.setHeader('content-type', 'text/html')
        return void res.end('<p>x</p>')
      }
      if (url === '/redirect-ok') {
        res.statusCode = 302
        res.setHeader('location', '/ok')
        return void res.end()
      }
      if (url === '/redirect-metadata') {
        res.statusCode = 302
        res.setHeader('location', 'http://169.254.169.254/latest/meta-data/')
        return void res.end()
      }
      if (url === '/redirect-private') {
        res.statusCode = 301
        res.setHeader('location', 'http://10.0.0.1:80/secret')
        return void res.end()
      }
      if (url === '/redirect-file') {
        res.statusCode = 302
        res.setHeader('location', 'file:///etc/passwd')
        return void res.end()
      }
      if (url === '/loop') {
        res.statusCode = 302
        res.setHeader('location', '/loop')
        return void res.end()
      }
      if (url.startsWith('/chain/')) {
        const n = Number(url.split('/')[2])
        res.statusCode = 302
        res.setHeader('location', n > 0 ? `/chain/${n - 1}` : '/ok')
        return void res.end()
      }
      res.statusCode = 500
      res.end()
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })
  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())))

  const loopbackOnly = createSafeFetch({ allowAddress: (ip) => ip === '127.0.0.1', allowAnyPort: true })

  it('blocks the loopback server by default, even with every port allowed', async () => {
    const before = hits.length
    await expect(createSafeFetch({ allowAnyPort: true })(`${base}/ok`, { maxBytes: 1000 })).rejects.toMatchObject({ code: 'blocked' })
    await expect(safeFetch(`${base}/ok`, { maxBytes: 1000 })).rejects.toMatchObject({ code: 'blocked' })
    expect(hits.length).toBe(before) // never connected
  })

  it('blocks a hostname that resolves to loopback (checked inside the connection lookup)', async () => {
    const port = new URL(base).port
    const before = hits.length
    await expect(createSafeFetch({ allowAnyPort: true })(`http://localhost:${port}/ok`, { maxBytes: 1000 })).rejects.toMatchObject({ code: 'blocked' })
    expect(hits.length).toBe(before)
  })

  it('fetches when the test override allows the address', async () => {
    const result = await loopbackOnly(`${base}/ok`, { contentTypes: /xml/, maxBytes: 1000 })
    expect(result.status).toBe(200)
    expect(result.body.toString()).toBe('<rss/>')
    expect(result.contentType).toContain('rss')
  })

  it('decompresses gzip and caps the decompressed size (zip bomb)', async () => {
    expect((await loopbackOnly(`${base}/gzip`, { maxBytes: 1000 })).body.toString()).toBe('<rss>zipped</rss>')
    await expect(loopbackOnly(`${base}/bomb`, { maxBytes: 100_000 })).rejects.toMatchObject({ code: 'too-large' })
  })

  it('enforces the byte cap with and without a content-length header', async () => {
    await expect(loopbackOnly(`${base}/big`, { maxBytes: 1000 })).rejects.toMatchObject({ code: 'too-large' })
    await expect(loopbackOnly(`${base}/big-chunked`, { maxBytes: 50_000 })).rejects.toMatchObject({ code: 'too-large' })
  })

  it('times out slow servers', async () => {
    await expect(loopbackOnly(`${base}/hang`, { maxBytes: 1000, timeoutMs: 200 })).rejects.toMatchObject({ code: 'timeout' })
  })

  it('checks status and content type', async () => {
    await expect(loopbackOnly(`${base}/404`, { maxBytes: 1000 })).rejects.toMatchObject({ code: 'http' })
    await expect(loopbackOnly(`${base}/html`, { contentTypes: /^image\//, maxBytes: 1000 })).rejects.toMatchObject({ code: 'content-type' })
  })

  it('follows redirects and re-validates every hop', async () => {
    expect((await loopbackOnly(`${base}/redirect-ok`, { maxBytes: 1000 })).body.toString()).toBe('<rss/>')
    expect((await loopbackOnly(`${base}/chain/2`, { maxBytes: 1000 })).body.toString()).toBe('<rss/>')
    await expect(loopbackOnly(`${base}/redirect-metadata`, { maxBytes: 1000 })).rejects.toMatchObject({ code: 'blocked' })
    await expect(loopbackOnly(`${base}/redirect-private`, { maxBytes: 1000 })).rejects.toMatchObject({ code: 'blocked' })
    await expect(loopbackOnly(`${base}/redirect-file`, { maxBytes: 1000 })).rejects.toMatchObject({ code: 'invalid-url' })
  })

  it('gives up after 3 redirects', async () => {
    await expect(loopbackOnly(`${base}/loop`, { maxBytes: 1000 })).rejects.toMatchObject({ code: 'redirect' })
    await expect(loopbackOnly(`${base}/chain/3`, { maxBytes: 1000 })).rejects.toMatchObject({ code: 'redirect' })
    expect((await loopbackOnly(`${base}/chain/2`, { maxBytes: 1000 })).status).toBe(200)
  })
})
