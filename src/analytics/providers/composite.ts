/**
 * Combines backends: collection fans out to every collector (each failure isolated), and each query
 * method is answered by `query` unless `overrides` routes it elsewhere (e.g. related articles from an
 * in-house recommendation engine while PostHog keeps traffic). See docs/analytics.md.
 */
import type {
  AnalyticsCollector,
  AnalyticsProvider,
  AnalyticsQueryProvider,
  ProviderStatus,
  QueryMethod,
} from '../types'

export interface CompositeOptions {
  id?: string
  collectors: AnalyticsCollector[]
  query: AnalyticsQueryProvider
  overrides?: Partial<Record<QueryMethod, AnalyticsQueryProvider>>
  /** Called when one collector fails; the others still run. */
  onCollectorError?: (collectorId: string, error: unknown) => void
}

const METHODS: QueryMethod[] = [
  'getOverview',
  'getTopContent',
  'getTrending',
  'getEngagement',
  'getJourneys',
  'getRelatedContent',
  'getTrafficSources',
  'getPopularCategories',
  'getUserInterests',
  'getTrafficLocations',
  'getAdPerformance',
]

export function composeProviders(options: CompositeOptions): AnalyticsProvider {
  const { collectors, overrides = {}, query: primary } = options
  const id = options.id ?? [primary.id, ...collectors.map((c) => c.id).filter((c) => c !== primary.id)].join('+')
  const routed = (method: QueryMethod): AnalyticsQueryProvider => overrides[method] ?? primary

  const query = {
    id,
    label: primary.label,
    status(): ProviderStatus {
      // Configured when every provider that answers something is configured.
      const used = new Set<AnalyticsQueryProvider>(METHODS.map(routed))
      for (const provider of used) {
        const status = provider.status()
        if (!status.configured) return status
      }
      return { configured: true }
    },
  } as AnalyticsQueryProvider & Record<string, unknown>
  for (const method of METHODS) {
    ;(query as Record<string, unknown>)[method] = (q: Parameters<AnalyticsQueryProvider[QueryMethod]>[0]) => routed(method)[method](q)
  }

  const collector: AnalyticsCollector = {
    async capture(events, context) {
      await Promise.all(
        collectors
          .filter((c) => c.enabled)
          .map((c) => c.capture(events, context).catch((error: unknown) => options.onCollectorError?.(c.id, error))),
      )
    },
    enabled: collectors.some((c) => c.enabled),
    id,
  }

  return { collector, id, query }
}
