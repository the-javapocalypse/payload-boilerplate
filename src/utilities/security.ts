/**
 * Boot-time security config helpers (pure, so they can be unit tested).
 */

const PLACEHOLDERS = new Set(['', 'YOUR_SECRET_HERE', 'changeme', 'secret'])

/**
 * PAYLOAD_SECRET signs sessions, post-unlock cookies and anti-spam tokens. Missing is always fatal
 * (except during `next build`, which only analyses code); in production a short or placeholder value is too.
 */
export function requirePayloadSecret(env: Record<string, string | undefined> = process.env): string {
  const secret = env.PAYLOAD_SECRET?.trim() ?? ''
  if (env.NEXT_PHASE === 'phase-production-build') return secret || 'build-phase-placeholder-not-used-at-runtime'
  if (!secret) throw new Error('PAYLOAD_SECRET is not set. Generate one with: openssl rand -hex 32')
  if (env.NODE_ENV === 'production' && (secret.length < 32 || PLACEHOLDERS.has(secret))) {
    throw new Error('PAYLOAD_SECRET is too weak for production (need 32+ random characters). Use: openssl rand -hex 32')
  }
  return secret
}

/**
 * Origins allowed to send cookie-authenticated API requests (Payload `csrf`). Derived from
 * NEXT_PUBLIC_SERVER_URL plus optional comma-separated CSRF_ORIGINS. A localhost URL also allows
 * 127.0.0.1 on the same port. Empty list means Payload applies no origin check.
 */
export function csrfOrigins(env: Record<string, string | undefined> = process.env): string[] {
  const origins = new Set<string>()
  const add = (value: string | undefined) => {
    if (!value) return
    try {
      const url = new URL(value.trim())
      origins.add(url.origin)
      if (url.hostname === 'localhost') origins.add(`${url.protocol}//127.0.0.1${url.port ? `:${url.port}` : ''}`)
    } catch {
      // ignore malformed entries
    }
  }
  add(env.NEXT_PUBLIC_SERVER_URL)
  for (const entry of (env.CSRF_ORIGINS ?? '').split(',')) add(entry)
  return [...origins]
}
