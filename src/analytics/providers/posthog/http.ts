/** PostHog HTTP: Query API (HogQL) and batch capture. All network access of the adapter lives here. */
import { AnalyticsProviderError } from '../../types'
import type { PosthogConfig } from './config'

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

export const QUERY_TIMEOUT_MS = 15_000
export const CAPTURE_TIMEOUT_MS = 5_000
/** PostHog allows 3 concurrent queries per team; stay within it from this process. */
export const MAX_CONCURRENT_QUERIES = 3

export interface HogQLRequest {
  name: string
  sql: string
}

/** Tiny semaphore so a dashboard of 10 widgets does not exceed PostHog's concurrency quota. */
export function createLimiter(max: number) {
  let active = 0
  const waiting: (() => void)[] = []
  return async function run<T>(task: () => Promise<T>): Promise<T> {
    if (active >= max) await new Promise<void>((resolve) => waiting.push(resolve))
    active++
    try {
      return await task()
    } finally {
      active--
      waiting.shift()?.()
    }
  }
}

function retryAfterSeconds(res: Response): number | undefined {
  const value = res.headers.get('retry-after')
  if (!value) return undefined
  const seconds = Number(value)
  if (Number.isFinite(seconds)) return Math.max(0, Math.round(seconds))
  const date = Date.parse(value)
  return Number.isFinite(date) ? Math.max(0, Math.round((date - Date.now()) / 1000)) : undefined
}

function mapNetworkError(error: unknown): AnalyticsProviderError {
  const name = (error as { name?: string } | null)?.name
  if (name === 'TimeoutError' || name === 'AbortError') return new AnalyticsProviderError('timeout', 'PostHog did not answer in time.')
  return new AnalyticsProviderError('unavailable', 'PostHog could not be reached.')
}

export async function runHogQL(
  config: PosthogConfig,
  request: HogQLRequest,
  fetchImpl: FetchLike = fetch,
): Promise<unknown[][]> {
  const url = `${config.apiHost}/api/projects/${encodeURIComponent(config.projectId)}/query/`
  let res: Response
  try {
    res = await fetchImpl(url, {
      body: JSON.stringify({ name: request.name, query: { kind: 'HogQLQuery', query: request.sql } }),
      cache: 'no-store',
      headers: { Authorization: `Bearer ${config.personalKey}`, 'Content-Type': 'application/json' },
      method: 'POST',
      signal: AbortSignal.timeout(QUERY_TIMEOUT_MS),
    })
  } catch (error) {
    throw mapNetworkError(error)
  }
  if (res.status === 429) {
    throw new AnalyticsProviderError('rate_limited', 'PostHog query limit reached. Cached results stay visible.', retryAfterSeconds(res))
  }
  if (res.status === 401 || res.status === 403) {
    throw new AnalyticsProviderError('auth', 'PostHog rejected the personal API key (check POSTHOG_PERSONAL_API_KEY, its "Query: read" scope and POSTHOG_PROJECT_ID).')
  }
  if (res.status >= 500) throw new AnalyticsProviderError('unavailable', `PostHog is unavailable (HTTP ${res.status}).`)
  if (!res.ok) throw new AnalyticsProviderError('bad_response', `PostHog refused the query "${request.name}" (HTTP ${res.status}).`)
  let body: unknown
  try {
    body = await res.json()
  } catch {
    throw new AnalyticsProviderError('bad_response', 'PostHog returned invalid JSON.')
  }
  const results = (body as { results?: unknown } | null)?.results
  if (!Array.isArray(results)) throw new AnalyticsProviderError('bad_response', `PostHog returned no results for "${request.name}".`)
  return results.filter((row): row is unknown[] => Array.isArray(row))
}

export interface PosthogBatchItem {
  event: string
  distinct_id: string
  timestamp: string
  properties: Record<string, unknown>
}

export async function sendBatch(config: PosthogConfig, batch: PosthogBatchItem[], fetchImpl: FetchLike = fetch): Promise<void> {
  if (!batch.length) return
  let res: Response
  try {
    res = await fetchImpl(`${config.host}/batch/`, {
      body: JSON.stringify({ api_key: config.projectKey, batch }),
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
      signal: AbortSignal.timeout(CAPTURE_TIMEOUT_MS),
    })
  } catch (error) {
    throw mapNetworkError(error)
  }
  if (!res.ok) throw new AnalyticsProviderError(res.status === 429 ? 'rate_limited' : 'unavailable', `PostHog capture failed (HTTP ${res.status}).`)
}
