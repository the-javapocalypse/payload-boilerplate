import { rangeDays } from './range'
import type { AnalyticsQuery, Engagement, OverviewTotals, WidgetDataMap, WidgetKind } from './types'

const zeroTotals = (): OverviewTotals => ({ articleViews: 0, avgEngagedSeconds: null, pageViews: 0, sessions: 0 })

export const emptyEngagement = (): Engagement => ({
  avgEngagedSeconds: null,
  avgScrollDepth: null,
  engagedViews: 0,
  items: [],
  medianEngagedSeconds: null,
  milestones: { 25: 0, 50: 0, 75: 0, 100: 0 },
  readThroughRate: null,
})

/** Valid, empty data for every widget (used by the noop provider and as a safe default). */
export function emptyData<K extends WidgetKind>(kind: K, query: AnalyticsQuery): WidgetDataMap[K] {
  const zeroSeries = () => rangeDays(query.range).map((date) => ({ date, value: 0 }))
  const all: { [P in WidgetKind]: () => WidgetDataMap[P] } = {
    categories: () => ({ items: [], totalViews: 0 }),
    engagement: emptyEngagement,
    interests: () => ({ categories: [], tags: [] }),
    journeys: () => ({ after: [], before: [], focus: null, focusViews: 0, transitions: [] }),
    locations: () => ({ cities: [], countries: [], totalSessions: 0 }),
    overview: () => ({ current: zeroTotals(), pageViewSeries: zeroSeries(), previous: zeroTotals(), sessionSeries: zeroSeries() }),
    related: () => ({ focus: null, items: [], pairs: [] }),
    topContent: () => ({ items: [], totalViews: 0 }),
    trafficSources: () => ({ referrers: [], sources: [], totalSessions: 0 }),
    trending: () => ({ items: [], minViews: trendingFloor(query.range.days) }),
  }
  return all[kind]() as WidgetDataMap[K]
}

/** Minimum current-period views for "trending" (docs/analytics.md). */
export function trendingFloor(days: number): number {
  return Math.max(5, Math.round(days / 3))
}
