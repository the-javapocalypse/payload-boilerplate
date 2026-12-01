import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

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

/** Client IP from the proxy headers. Only meaningful behind a trusted proxy; hashed before storing. */
export function clientIp(h: Headers): string | null {
  const forwarded = h.get('x-forwarded-for')?.split(',')[0]?.trim()
  return forwarded || h.get('x-real-ip') || null
}
