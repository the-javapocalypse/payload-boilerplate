import type { AnalyticsService, Viewer } from '@/analytics/service'
import type { AnalyticsQuery, AnalyticsResult, WidgetDataMap, WidgetKind } from '@/analytics/types'

export type WidgetResults = { [K in WidgetKind]?: AnalyticsResult<WidgetDataMap[K]> }

export const ALL_WIDGETS: WidgetKind[] = [
  'overview',
  'topContent',
  'trending',
  'engagement',
  'journeys',
  'related',
  'trafficSources',
  'categories',
  'interests',
  'locations',
  'adPerformance',
]

/**
 * Loads widgets in parallel through the service. The service never throws, but a broken provider or
 * cache must still not take the page down, so each call is isolated again here.
 */
export async function loadWidgets(
  service: AnalyticsService,
  viewer: Viewer,
  query: AnalyticsQuery,
  kinds: WidgetKind[] = ALL_WIDGETS,
  queryFor: (kind: WidgetKind) => AnalyticsQuery = () => query,
): Promise<WidgetResults> {
  const entries = await Promise.all(
    kinds.map(async (kind) => {
      const q = queryFor(kind)
      try {
        return [kind, await service.run(kind, q, viewer)] as const
      } catch {
        const failed: AnalyticsResult<never> = {
          data: null,
          error: { code: 'unknown', message: 'The analytics service failed.' },
          generatedAt: new Date().toISOString(),
          provider: service.providerId,
          range: q.range,
          status: 'error',
        }
        return [kind, failed] as const
      }
    }),
  )
  return Object.fromEntries(entries) as WidgetResults
}
