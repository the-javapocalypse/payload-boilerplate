import { emptyData } from '../empty'
import type { AnalyticsProvider, AnalyticsQuery, AnalyticsQueryProvider } from '../types'

export const NOT_CONFIGURED_SETUP = [
  'Set ANALYTICS_PROVIDER=demo in .env to preview the dashboard with sample data built from your posts.',
  'Or set ANALYTICS_PROVIDER=posthog plus POSTHOG_HOST, POSTHOG_PROJECT_API_KEY, POSTHOG_PROJECT_ID and POSTHOG_PERSONAL_API_KEY.',
  'Restart the server after changing .env. Details: docs/analytics.md.',
]

/** `none`: collects nothing, answers every query with empty data and reports itself as not configured. */
export const NOT_CONFIGURED_REASON = 'ANALYTICS_PROVIDER is not set, so visitors are not tracked and there is nothing to show yet.'

export function createNoopProvider(reason = NOT_CONFIGURED_REASON): AnalyticsProvider {
  const empty = <K extends Parameters<typeof emptyData>[0]>(kind: K) => async (query: AnalyticsQuery) => emptyData(kind, query)
  const query: AnalyticsQueryProvider = {
    getAdPerformance: empty('adPerformance'),
    getEngagement: empty('engagement'),
    getJourneys: empty('journeys'),
    getOverview: empty('overview'),
    getPopularCategories: empty('categories'),
    getRelatedContent: empty('related'),
    getTopContent: empty('topContent'),
    getTrafficLocations: empty('locations'),
    getTrafficSources: empty('trafficSources'),
    getTrending: empty('trending'),
    getUserInterests: empty('interests'),
    id: 'none',
    label: 'Not configured',
    status: () => ({ configured: false, reason, setup: NOT_CONFIGURED_SETUP }),
  }
  return {
    collector: { capture: async () => undefined, enabled: false, id: 'none' },
    id: 'none',
    query,
  }
}
