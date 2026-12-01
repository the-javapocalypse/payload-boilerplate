import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { isIP } from 'node:net'

/**
 * Anti-spam helpers shared by the public comment form and the form builder: a signed "rendered at"
 * token (minimum time on page), a salted IP hash, and the rate-limit constants. The scope string
 * keeps tokens and hashes of different features from being interchangeable.
 */

/** Minimum seconds between the form being rendered and submitted (bots post instantly). */
export const MIN_FORM_SECONDS = 3
/** A form token older than this is refused ("reload the page"). */
export const MAX_FORM_AGE_SECONDS = 60 * 60 * 24
export const RATE_LIMIT_MAX = 5
export const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000

const secretOf = (secret?: string) => secret ?? (process.env.PAYLOAD_SECRET || '')

function macFor(scope: string, id: number | string, issuedAt: number, secret: string): string {
  return createHmac('sha256', secret).update(`${scope}:${id}:${issuedAt}`).digest('hex')
}

/** Signed token `<unix ms>.<hmac>`, bound to one scope and one document id. */
export function signFormToken(scope: string, id: number | string, now: number = Date.now(), secret?: string): string {
  return `${now}.${macFor(scope, id, now, secretOf(secret))}`
}

export type TokenCheck = { ok: true; ageSeconds: number } | { ok: false; reason: 'invalid' | 'tooFast' | 'expired' }

/** Verifies signature, minimum time on page and maximum age. */
export function verifyFormToken(
  scope: string,
  id: number | string,
  token: unknown,
  { now = Date.now(), secret }: { now?: number; secret?: string } = {},
): TokenCheck {
  if (typeof token !== 'string') return { ok: false, reason: 'invalid' }
  const [issued, mac] = token.split('.')
  const issuedAt = Number(issued)
  if (!mac || !Number.isFinite(issuedAt)) return { ok: false, reason: 'invalid' }
  const expected = Buffer.from(macFor(scope, id, issuedAt, secretOf(secret)))
  const actual = Buffer.from(mac)
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return { ok: false, reason: 'invalid' }
  }
  const ageSeconds = (now - issuedAt) / 1000
  if (ageSeconds < MIN_FORM_SECONDS) return { ok: false, reason: 'tooFast' }
  if (ageSeconds > MAX_FORM_AGE_SECONDS) return { ok: false, reason: 'expired' }
  return { ok: true, ageSeconds }
}

/** Salted SHA-256 of an IP. The raw address is never stored. */
export function hashIpFor(scope: string, ip: string, secret?: string): string {
  return createHash('sha256').update(`${scope}:${secretOf(secret)}:${ip}`).digest('hex')
}

/** Limit for the shared "unknown IP" bucket (everyone together), so a flood is capped without locking out real visitors. */
export const SHARED_BUCKET_MAX = RATE_LIMIT_MAX * 10

/** The rate limit that applies to a client IP (null means the shared bucket). */
export const rateLimitFor = (ip: string | null | undefined): number => (ip ? RATE_LIMIT_MAX : SHARED_BUCKET_MAX)

/**
 * Client IP, or null when it cannot be determined safely.
 *
 * Next fills `x-forwarded-for` from the socket only when the header is absent, so a client can send
 * its own. Therefore the headers are IGNORED unless `TRUST_PROXY_HEADERS=true` (set it only behind a
 * reverse proxy that appends to `x-forwarded-for`). When trusted, the entry added by our own proxy is
 * used: the Nth from the right, `TRUST_PROXY_HOPS` (default 1). Entries further left are client-
 * controlled and never used. Untrusted gives null, i.e. one shared (more generous) rate-limit bucket.
 */
export function clientIp(h: Headers, env: Record<string, string | undefined> = process.env): string | null {
  if (!/^(1|true|yes)$/i.test(env.TRUST_PROXY_HEADERS ?? '')) return null
  const hops = Math.max(1, Number.parseInt(env.TRUST_PROXY_HOPS ?? '1', 10) || 1)
  const entries = (h.get('x-forwarded-for') ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
  const candidate = entries.length >= hops ? entries[entries.length - hops] : h.get('x-real-ip')?.trim()
  return candidate && isIP(candidate) ? candidate : null
}
