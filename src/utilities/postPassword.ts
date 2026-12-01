import { createHmac, timingSafeEqual } from 'node:crypto'

/** Name of the httpOnly cookie that proves a visitor unlocked one password-protected post. */
export function postUnlockCookieName(postId: number | string): string {
  return `post_unlock_${postId}`
}

/**
 * HMAC (hex) of the post id with the site secret. The current password is part of the message,
 * so changing a post's password invalidates every cookie issued for it.
 */
export function signPostUnlock(
  postId: number | string,
  password: string,
  secret: string = process.env.PAYLOAD_SECRET || '',
): string {
  return createHmac('sha256', secret).update(`post:${postId}:${password}`).digest('hex')
}

/** Constant-time check of a presented cookie value. */
export function verifyPostUnlock(
  postId: number | string,
  password: string,
  presented: string | null | undefined,
  secret: string = process.env.PAYLOAD_SECRET || '',
): boolean {
  if (!presented || !password) return false
  const expected = Buffer.from(signPostUnlock(postId, password, secret))
  const actual = Buffer.from(presented)
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

/** Constant-time comparison of an entered password to the stored one. */
export function passwordMatches(entered: string, stored: string): boolean {
  if (!stored) return false
  const a = createHmac('sha256', 'cmp').update(entered).digest()
  const b = createHmac('sha256', 'cmp').update(stored).digest()
  return timingSafeEqual(a, b)
}
