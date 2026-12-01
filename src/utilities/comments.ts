import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

/** Minimum seconds between the form being rendered and submitted (bots post instantly). */
export const MIN_FORM_SECONDS = 3
/** A form token older than this is refused ("reload the page"). */
export const MAX_FORM_AGE_SECONDS = 60 * 60 * 24
export const RATE_LIMIT_MAX = 5
export const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000
export const MAX_BODY_LENGTH = 5000
export const DEFAULT_THREAD_DEPTH = 3

const secretOf = (secret?: string) => secret ?? (process.env.PAYLOAD_SECRET || '')

function macFor(postId: number | string, issuedAt: number, secret: string): string {
  return createHmac('sha256', secret).update(`comment-form:${postId}:${issuedAt}`).digest('hex')
}

/** Signed "rendered at" token for the comment form: `<unix ms>.<hmac>`. Bound to one post. */
export function signCommentToken(postId: number | string, now: number = Date.now(), secret?: string): string {
  return `${now}.${macFor(postId, now, secretOf(secret))}`
}

export type TokenCheck = { ok: true; ageSeconds: number } | { ok: false; reason: 'invalid' | 'tooFast' | 'expired' }

/** Verifies signature, minimum time on page and maximum age. */
export function verifyCommentToken(
  postId: number | string,
  token: unknown,
  { now = Date.now(), secret }: { now?: number; secret?: string } = {},
): TokenCheck {
  if (typeof token !== 'string') return { ok: false, reason: 'invalid' }
  const [issued, mac] = token.split('.')
  const issuedAt = Number(issued)
  if (!mac || !Number.isFinite(issuedAt)) return { ok: false, reason: 'invalid' }
  const expected = Buffer.from(macFor(postId, issuedAt, secretOf(secret)))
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
export function hashIp(ip: string, secret?: string): string {
  return createHash('sha256').update(`comment-ip:${secretOf(secret)}:${ip}`).digest('hex')
}

/** One keyword per line; blank lines ignored. */
export function parseKeywords(list: string | null | undefined): string[] {
  return (list ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim().toLowerCase())
    .filter(Boolean)
}

/** Case-insensitive substring match of any listed keyword against the text. */
export function matchesKeywords(text: string, list: string | null | undefined): boolean {
  const haystack = text.toLowerCase()
  return parseKeywords(list).some((keyword) => haystack.includes(keyword))
}

export function countLinks(text: string): number {
  return (text.match(/https?:\/\/|www\./gi) ?? []).length
}

export type DepthNode = { id: number | string; parent?: number | string | null }

/** 1 for a top-level comment, 2 for a reply to it, and so on. Cycle-safe. */
export function commentDepth(id: number | string, byId: Map<number | string, DepthNode>): number {
  let depth = 0
  let current: number | string | null | undefined = id
  const seen = new Set<number | string>()
  while (current != null && byId.has(current) && !seen.has(current)) {
    seen.add(current)
    depth += 1
    current = byId.get(current)?.parent
  }
  return depth
}

/** True when the post is older than `closeAfterDays` (0 or empty means never). */
export function commentsClosed({
  closeAfterDays,
  now = Date.now(),
  publishedAt,
}: {
  closeAfterDays: number | null | undefined
  now?: number
  publishedAt: string | null | undefined
}): boolean {
  const days = Number(closeAfterDays)
  if (!Number.isFinite(days) || days <= 0 || !publishedAt) return false
  const published = Date.parse(publishedAt)
  if (Number.isNaN(published)) return false
  return now - published > days * 24 * 60 * 60 * 1000
}

export type CommentSettings = {
  blocklistKeywords: string
  closeAfterDays: number
  enabled: boolean
  moderationKeywords: string
  requireApproval: boolean
  requireNameEmail: boolean
  threadDepth: number
}

type SettingsLike = {
  commentBlocklistKeywords?: string | null
  commentModerationKeywords?: string | null
  commentsCloseAfterDays?: number | null
  commentsEnabled?: boolean | null
  commentsRequireApproval?: boolean | null
  commentsRequireNameEmail?: boolean | null
  commentsThreadDepth?: number | null
}

/** Site settings with the Discussion defaults applied (a row saved before the fields existed has nulls). */
export function commentSettings(settings: SettingsLike | null | undefined): CommentSettings {
  const depth = Number(settings?.commentsThreadDepth)
  return {
    blocklistKeywords: settings?.commentBlocklistKeywords ?? '',
    closeAfterDays: Math.max(0, Number(settings?.commentsCloseAfterDays) || 0),
    enabled: settings?.commentsEnabled !== false,
    moderationKeywords: settings?.commentModerationKeywords ?? '',
    requireApproval: settings?.commentsRequireApproval !== false,
    requireNameEmail: settings?.commentsRequireNameEmail !== false,
    threadDepth: Number.isFinite(depth) && depth >= 1 ? Math.min(Math.floor(depth), 10) : DEFAULT_THREAD_DEPTH,
  }
}

export type ThreadedComment<T extends DepthNode = DepthNode> = T & { children: ThreadedComment<T>[] }

/**
 * Nests a flat, oldest-first list. A reply whose parent is missing (unapproved or deleted) is
 * dropped with it; nesting beyond `maxDepth` is flattened under the deepest allowed ancestor.
 */
export function buildCommentTree<T extends DepthNode>(flat: T[], maxDepth: number): ThreadedComment<T>[] {
  const nodes = new Map<number | string, ThreadedComment<T>>()
  for (const item of flat) nodes.set(item.id, { ...item, children: [] })
  const roots: ThreadedComment<T>[] = []
  const depthOf = new Map<number | string, number>()

  for (const item of flat) {
    const node = nodes.get(item.id)!
    if (item.parent == null) {
      depthOf.set(item.id, 1)
      roots.push(node)
      continue
    }
    let parent = nodes.get(item.parent)
    if (!parent) continue
    let parentDepth = depthOf.get(parent.id) ?? 1
    // Flatten past the limit: attach to the deepest allowed ancestor.
    while (parentDepth >= maxDepth && parent.parent != null) {
      const up = nodes.get(parent.parent)
      if (!up) break
      parent = up
      parentDepth -= 1
    }
    depthOf.set(item.id, Math.min(parentDepth + 1, maxDepth))
    parent.children.push(node)
  }
  return roots
}
