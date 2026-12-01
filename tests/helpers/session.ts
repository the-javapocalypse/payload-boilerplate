import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { request as playwrightRequest, type APIRequestContext } from '@playwright/test'

import { testUser } from './testUser'

const BASE = 'http://localhost:3000'
const TOKEN_FILE = path.resolve('node_modules', '.cache', 'e2e-token')

/**
 * Every spec used to log the shared e2e user in on its own. Payload stores sessions as an array on
 * the user row and adds one with read-modify-write, so parallel logins lose each other's session and
 * the loser's token is then treated as anonymous (403s, empty lists). We log in exactly once in
 * globalSetup and every test reuses that token.
 */
export async function createSharedSession(): Promise<void> {
  const res = await fetch(`${BASE}/api/users/login`, {
    body: JSON.stringify(testUser),
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
  })
  if (!res.ok) throw new Error(`e2e shared login failed: ${res.status}`)
  const { token } = (await res.json()) as { token: string }
  mkdirSync(path.dirname(TOKEN_FILE), { recursive: true })
  writeFileSync(TOKEN_FILE, token)
}

export function sharedToken(): string {
  return readFileSync(TOKEN_FILE, 'utf8').trim()
}

/**
 * Payload only accepts cookie auth from non-browser clients when an allowed Origin is sent (the
 * `csrf` list, see src/utilities/security.ts). Browsers always send it; fetch/Playwright request
 * contexts do not, so add it.
 */
export const AUTH_ORIGIN = BASE

/** Headers for fetch-based callers: the session cookie plus the site Origin. */
export function authHeaders(): Record<string, string> {
  return { Cookie: authCookie(), Origin: AUTH_ORIGIN }
}

/** `Cookie` header value for fetch-based callers. */
export function authCookie(): string {
  return `payload-token=${sharedToken()}`
}

/** A fresh API context already authenticated as the shared e2e user. Dispose it when done. */
export async function authedRequest(): Promise<APIRequestContext> {
  return playwrightRequest.newContext({ baseURL: BASE, extraHTTPHeaders: authHeaders() })
}
