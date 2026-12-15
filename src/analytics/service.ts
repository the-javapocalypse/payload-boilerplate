/**
 * The analytics service: the only API the admin uses. Wraps a query provider with access control, the
 * result envelope, caching, per-widget failure isolation and content enrichment (current titles, URLs).
 */
import { isAdminOrEditorUser } from '../access'
import { adminCreativeUrl, enrichRef, type ContentDirectory, type ContentRecord, type CreativeRecord } from './content'
import {
  AnalyticsProviderError,
  PARTIAL_KEY,
  WIDGET_METHODS,
  type AnalyticsError,
  type AnalyticsQuery,
  type AnalyticsQueryProvider,
  type AdPerformance,
  type AnalyticsResult,
  type ProviderStatus,
  type ContentRef,
  type TermRef,
  type WidgetDataMap,
  type WidgetKind,
} from './types'

/** Runs `fn` through a cache identified by `keyParts`, tagged with `tags`. Errors must not be cached. */
export type CacheRunner = <T>(keyParts: string[], tags: string[], fn: () => Promise<T>) => Promise<T>

export const noCache: CacheRunner = (_key, _tags, fn) => fn()

export const ANALYTICS_CACHE_TAG = 'analytics'

export type Viewer = { id?: number | string; role?: string | null } | null | undefined

export interface AnalyticsServiceOptions {
  provider: AnalyticsQueryProvider
  content?: ContentDirectory
  cache?: CacheRunner
  now?: () => number
  logger?: { error: (message: string) => void }
}

export interface AnalyticsService {
  readonly providerId: string
  readonly providerLabel: string
  readonly configured: boolean
  readonly status: ProviderStatus
  run<K extends WidgetKind>(kind: K, query: AnalyticsQuery, viewer: Viewer): Promise<AnalyticsResult<WidgetDataMap[K]>>
}

/** Whether a user may see analytics: administrators and editors. */
export const canViewAnalytics = (viewer: Viewer): boolean => isAdminOrEditorUser(viewer)

function toError(error: unknown): AnalyticsError {
  if (error instanceof AnalyticsProviderError) {
    return { code: error.code, message: error.message, ...(error.retryAfter !== undefined ? { retryAfter: error.retryAfter } : {}) }
  }
  return { code: 'unknown', message: 'The analytics provider failed to answer.' }
}

const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value)

function looksLikeContent(value: Record<string, unknown>): boolean {
  return typeof value.id === 'string' && typeof value.slug === 'string' && typeof value.title === 'string'
}

function looksLikeTerm(value: Record<string, unknown>): boolean {
  return Object.keys(value).length === 2 && typeof value.slug === 'string' && typeof value.name === 'string'
}

/** Deep copy with content refs and term names refreshed from the CMS. */
export function enrichData<T>(data: T, articles: ContentRecord[]): T {
  const byId = new Map(articles.map((a) => [a.id, a]))
  const terms = new Map<string, string>()
  for (const a of articles) for (const t of [...a.categories, ...a.tags]) if (!terms.has(t.slug)) terms.set(t.slug, t.name)
  const walk = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(walk)
    if (!isRecord(value)) return value
    if (looksLikeContent(value)) return enrichRef(value as unknown as ContentRef, byId)
    if (looksLikeTerm(value)) {
      const term = value as unknown as TermRef
      return { name: terms.get(term.slug) ?? term.name, slug: term.slug }
    }
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v)]))
  }
  return walk(data) as T
}

/** Names (and admin links) of ad creatives from the CMS. Unknown ids were deleted: they keep the id as name. */
export function enrichAdPerformance(data: AdPerformance, creatives: CreativeRecord[]): AdPerformance {
  const byId = new Map(creatives.map((c) => [c.id, c]))
  return {
    ...data,
    creatives: data.creatives.map((item) => {
      const record = byId.get(item.creative.id)
      if (!record) return { ...item, creative: { ...item.creative, deleted: true, name: item.creative.name || item.creative.id } }
      return { ...item, creative: { adminUrl: adminCreativeUrl(record.id), id: record.id, name: record.name } }
    }),
  }
}

export function createAnalyticsService(options: AnalyticsServiceOptions): AnalyticsService {
  const { provider } = options
  const cache = options.cache ?? noCache
  const now = options.now ?? (() => Date.now())
  const status = provider.status()

  return {
    configured: status.configured,
    status,
    providerId: provider.id,
    providerLabel: provider.label,

    async run(kind, query, viewer) {
      type Data = WidgetDataMap[typeof kind]
      const envelope = (extra: Partial<AnalyticsResult<Data>>): AnalyticsResult<Data> => ({
        data: null,
        generatedAt: new Date(now()).toISOString(),
        provider: provider.id,
        range: query.range,
        status: 'ok',
        ...extra,
      })
      if (!canViewAnalytics(viewer)) return envelope({ status: 'forbidden' })
      if (!status.configured) return envelope({ setup: status.setup, status: 'not_configured', ...(status.reason ? { error: { code: 'unknown', message: status.reason } } : {}) })

      const method = WIDGET_METHODS[kind]
      let cached: { data: Data; generatedAt: string }
      try {
        cached = await cache([provider.id, kind, JSON.stringify(query)], [ANALYTICS_CACHE_TAG, `${ANALYTICS_CACHE_TAG}:${kind}`], async () => ({
          data: (await (provider[method] as (q: AnalyticsQuery) => Promise<Data>)(query)) as Data,
          generatedAt: new Date(now()).toISOString(),
        }))
      } catch (error) {
        options.logger?.error(`[analytics] ${provider.id}.${method} failed: ${(error as Error)?.message ?? error}`)
        return envelope({ error: toError(error), status: 'error' })
      }

      let data = cached.data
      let partial = false
      if (isRecord(data) && PARTIAL_KEY in data) {
        partial = Boolean(data[PARTIAL_KEY])
        const { [PARTIAL_KEY]: _ignored, ...rest } = data as Record<string, unknown>
        data = rest as unknown as Data
      }
      if (options.content && kind === 'adPerformance') {
        try {
          const creatives = await options.content.listCreatives?.()
          if (creatives) data = enrichAdPerformance(data as AdPerformance, creatives) as unknown as Data
        } catch {
          // Cosmetic: ids stay as names.
        }
      } else if (options.content) {
        try {
          data = enrichData(data, await options.content.listArticles())
        } catch {
          // Enrichment is cosmetic: keep the provider's labels.
        }
      }
      return envelope({ data, generatedAt: cached.generatedAt, ...(partial ? { partial: true } : {}) })
    },
  }
}
