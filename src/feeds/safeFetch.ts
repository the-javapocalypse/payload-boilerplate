import dns from 'node:dns'
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import zlib from 'node:zlib'

import { FETCH_TIMEOUT_MS, USER_AGENT } from './config'

/**
 * SSRF-safe HTTP client for the feed importer. Feed, image and page URLs come from editors and from
 * third-party feeds, so every connection is checked against private/internal address ranges:
 *  - the address check runs inside the `lookup` used for the actual connection (no DNS-rebinding gap),
 *  - IP literals are checked before connecting (Node skips `lookup` for them),
 *  - redirects are followed by hand (max 3) and every hop is validated again,
 *  - only http/https on ports 80/443,
 *  - the body size is capped while streaming (also after decompression) and the whole request has a deadline.
 */

export class FetchError extends Error {
  constructor(
    message: string,
    readonly code: 'blocked' | 'content-type' | 'http' | 'invalid-url' | 'network' | 'redirect' | 'timeout' | 'too-large',
  ) {
    super(message)
    this.name = 'FetchError'
  }
}

export type FetchOptions = {
  /** Allowed `Content-Type` values (regexp on the lower-cased header). Omit to allow anything. */
  contentTypes?: RegExp
  maxBytes: number
  timeoutMs?: number
}

export type FetchResult = { body: Buffer; contentType: string; status: number; url: string }

/** Anything that can fetch a URL; the importer takes one so tests can serve fixtures without a network. */
export type Fetcher = (url: string, options: FetchOptions) => Promise<FetchResult>

/** Only for tests: lets a local server be reached while everything else stays blocked. */
export type SafeFetchTestOverrides = {
  allowAddress?: (address: string) => boolean
  allowAnyPort?: boolean
}

export const MAX_REDIRECTS = 3

const blocked = new net.BlockList()
for (const [network, prefix] of [
  ['0.0.0.0', 8], // "this" network, unspecified
  ['10.0.0.0', 8],
  ['100.64.0.0', 10], // CGNAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local, cloud metadata
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved, broadcast
] as const) {
  blocked.addSubnet(network, prefix, 'ipv4')
}
for (const [network, prefix] of [
  ['::', 128], // unspecified
  ['::1', 128], // loopback
  ['64:ff9b::', 96], // NAT64
  ['100::', 64], // discard
  ['2001::', 32], // Teredo
  ['2001:db8::', 32], // documentation
  ['2002::', 16], // 6to4
  ['fc00::', 7], // unique local
  ['fe80::', 10], // link-local
  ['ff00::', 8], // multicast
] as const) {
  blocked.addSubnet(network, prefix, 'ipv6')
}

/** Expands an IPv6 string to eight 16-bit groups, or null when it is not valid. */
function ipv6Groups(address: string): number[] | null {
  let text = address.split('%')[0]
  if (!net.isIPv6(text)) return null
  // Embedded dotted IPv4 tail (::ffff:1.2.3.4) -> two hex groups.
  const dotted = /^(.*:)(\d+\.\d+\.\d+\.\d+)$/.exec(text)
  if (dotted) {
    const octets = dotted[2].split('.').map(Number)
    text = `${dotted[1]}${((octets[0] << 8) | octets[1]).toString(16)}:${((octets[2] << 8) | octets[3]).toString(16)}`
  }
  const [head, tail] = text.split('::')
  const left = head ? head.split(':') : []
  const right = tail !== undefined && tail ? tail.split(':') : []
  const missing = 8 - left.length - right.length
  const all = tail === undefined ? left : [...left, ...Array<string>(Math.max(missing, 0)).fill('0'), ...right]
  if (all.length !== 8) return null
  return all.map((group) => parseInt(group, 16))
}

/** True when the address must never be connected to (private, loopback, link-local, CGNAT, multicast, ...). */
export function isBlockedAddress(address: string): boolean {
  const ip = address.replace(/^\[|\]$/g, '')
  if (net.isIPv4(ip)) return blocked.check(ip, 'ipv4')
  const groups = ipv6Groups(ip)
  if (!groups) return true // unparseable: fail closed
  // IPv4-mapped (::ffff:a.b.c.d) and IPv4-compatible (::a.b.c.d): judge the embedded IPv4 address.
  const leadingZero = groups.slice(0, 5).every((group) => group === 0)
  if (leadingZero && (groups[5] === 0xffff || groups[5] === 0)) {
    const v4 = `${groups[6] >> 8}.${groups[6] & 255}.${groups[7] >> 8}.${groups[7] & 255}`
    return blocked.check(v4, 'ipv4') || (groups[5] === 0 && groups[6] === 0 && groups[7] <= 1)
  }
  return blocked.check(ip.split('%')[0], 'ipv6')
}

function decoderFor(encoding: string | undefined): zlib.Gunzip | zlib.Inflate | zlib.BrotliDecompress | null {
  switch ((encoding ?? '').trim().toLowerCase()) {
    case 'gzip':
    case 'x-gzip':
      return zlib.createGunzip()
    case 'deflate':
      return zlib.createInflate()
    case 'br':
      return zlib.createBrotliDecompress()
    default:
      return null
  }
}

type Allowed = (address: string) => boolean

function makeLookup(allow: Allowed): net.LookupFunction {
  return (hostname, options, callback) => {
    dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
      if (error) return callback(error, '', 0)
      const list = addresses as dns.LookupAddress[]
      const bad = list.find((entry) => !allow(entry.address))
      if (bad || list.length === 0) {
        return callback(new FetchError('Address is not allowed', 'blocked') as NodeJS.ErrnoException, '', 0)
      }
      if (options.all) return (callback as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, list)
      return callback(null, list[0].address, list[0].family)
    })
  }
}

function requestOnce(
  target: URL,
  options: FetchOptions,
  allow: Allowed,
  deadline: number,
): Promise<{ location: string | null; result: FetchResult | null }> {
  return new Promise((resolve, reject) => {
    const remaining = deadline - Date.now()
    if (remaining <= 0) return reject(new FetchError('Request timed out', 'timeout'))
    const host = target.hostname.replace(/^\[|\]$/g, '')
    const secure = target.protocol === 'https:'
    const client = secure ? https : http
    let settled = false
    const fail = (error: Error) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      request.destroy()
      reject(error instanceof FetchError ? error : new FetchError(error.message || 'Network error', 'network'))
    }
    const finish = (value: { location: string | null; result: FetchResult | null }) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(value)
    }
    const request = client.request(
      {
        headers: {
          accept: '*/*',
          'accept-encoding': 'gzip, deflate, br',
          'user-agent': USER_AGENT,
        },
        host,
        lookup: makeLookup(allow),
        method: 'GET',
        path: `${target.pathname}${target.search}`,
        port: target.port || (secure ? 443 : 80),
        // One connection per request: nothing to leak between hops.
        agent: false,
      },
      (response) => {
        const status = response.statusCode ?? 0
        if (status >= 300 && status < 400 && response.headers.location) {
          response.resume()
          return finish({ location: response.headers.location, result: null })
        }
        if (status < 200 || status >= 300) {
          response.resume()
          return fail(new FetchError(`Server answered HTTP ${status}`, 'http'))
        }
        const contentType = String(response.headers['content-type'] ?? '').toLowerCase()
        if (options.contentTypes && !options.contentTypes.test(contentType)) {
          response.resume()
          return fail(new FetchError(`Unexpected content type "${contentType.split(';')[0] || 'unknown'}"`, 'content-type'))
        }
        const declared = Number(response.headers['content-length'])
        if (Number.isFinite(declared) && declared > options.maxBytes && !response.headers['content-encoding']) {
          response.resume()
          return fail(new FetchError('Response is too large', 'too-large'))
        }
        const chunks: Buffer[] = []
        let total = 0
        let raw = 0
        const sink = decoderFor(response.headers['content-encoding'] as string | undefined)
        const onData = (chunk: Buffer) => {
          total += chunk.length
          if (total > options.maxBytes) return fail(new FetchError('Response is too large', 'too-large'))
          chunks.push(chunk)
        }
        const onEnd = () => finish({ location: null, result: { body: Buffer.concat(chunks), contentType, status, url: target.toString() } })
        response.on('error', fail)
        response.on('data', (chunk: Buffer) => {
          raw += chunk.length
          if (raw > options.maxBytes) fail(new FetchError('Response is too large', 'too-large'))
        })
        if (sink) {
          sink.on('data', onData)
          sink.on('end', onEnd)
          sink.on('error', fail)
          response.pipe(sink)
        } else {
          response.on('data', onData)
          response.on('end', onEnd)
        }
      },
    )
    const timer = setTimeout(() => fail(new FetchError('Request timed out', 'timeout')), remaining)
    request.on('error', fail)
    request.end()
  })
}

function validateTarget(raw: string, allow: Allowed, overrides: SafeFetchTestOverrides): URL {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new FetchError('Not a valid URL', 'invalid-url')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new FetchError('Only http and https URLs are allowed', 'invalid-url')
  if (url.username || url.password) throw new FetchError('URLs with credentials are not allowed', 'invalid-url')
  const defaultPort = url.protocol === 'https:' ? '443' : '80'
  if (!overrides.allowAnyPort && url.port && url.port !== defaultPort) throw new FetchError('Only ports 80 and 443 are allowed', 'blocked')
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (!host) throw new FetchError('Not a valid URL', 'invalid-url')
  // IP literals skip `lookup`, so they are checked here.
  if (net.isIP(host) && !allow(host)) throw new FetchError('Address is not allowed', 'blocked')
  if (host.toLowerCase() === 'localhost' || host.toLowerCase().endsWith('.localhost')) {
    if (!allow('127.0.0.1')) throw new FetchError('Address is not allowed', 'blocked')
  }
  return url
}

/** Builds a fetcher. Production code uses the default `safeFetch`; the overrides exist for tests only. */
export function createSafeFetch(overrides: SafeFetchTestOverrides = {}): Fetcher {
  const allow: Allowed = (address) => !isBlockedAddress(address) || Boolean(overrides.allowAddress?.(address))
  return async (rawUrl, options) => {
    const deadline = Date.now() + (options.timeoutMs ?? FETCH_TIMEOUT_MS)
    let current = validateTarget(rawUrl, allow, overrides)
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      const { location, result } = await requestOnce(current, options, allow, deadline)
      if (result) return result
      if (hop === MAX_REDIRECTS) break
      let next: string
      try {
        next = new URL(location as string, current).toString()
      } catch {
        throw new FetchError('Invalid redirect', 'redirect')
      }
      current = validateTarget(next, allow, overrides)
    }
    throw new FetchError('Too many redirects', 'redirect')
  }
}

export const safeFetch: Fetcher = createSafeFetch()
