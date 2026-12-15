/**
 * Provider-agnostic analytics domain model. The admin dashboard and every server module depend on these
 * types only; providers (PostHog, demo, a future in-house engine) map their data to and from them.
 * See docs/analytics.md for the metric definitions.
 */

// ---------- Query shape ----------

export const RANGE_PRESETS = ['7d', '30d', '90d'] as const
export type RangePreset = (typeof RANGE_PRESETS)[number]

export interface AnalyticsRange {
  /** Inclusive start, ISO 8601 (UTC). */
  from: string
  /** Exclusive end, ISO 8601 (UTC). */
  to: string
  /** Whole days covered (used for "previous period" comparisons). */
  days: number
  preset: RangePreset | 'custom'
}

export interface AnalyticsQuery {
  range: AnalyticsRange
  /** Max rows per list. Always bounded by the service (1..50). */
  limit: number
  /** Optional category slug filter. */
  category?: string
  /** Optional focus/filter article id. */
  postId?: string
}

// ---------- Result envelope ----------

export type AnalyticsStatus = 'ok' | 'not_configured' | 'error' | 'forbidden'

export type AnalyticsErrorCode = 'auth' | 'rate_limited' | 'unavailable' | 'bad_response' | 'timeout' | 'unknown'

export interface AnalyticsError {
  code: AnalyticsErrorCode
  message: string
  /** Seconds to wait (rate limits). */
  retryAfter?: number
}

export interface AnalyticsResult<T> {
  status: AnalyticsStatus
  data: T | null
  /** Provider id that produced (or failed to produce) the data. */
  provider: string
  generatedAt: string
  range: AnalyticsRange
  /** True when some sub-query failed and the data is incomplete. */
  partial?: boolean
  error?: AnalyticsError
  /** Setup steps when status is `not_configured`. */
  setup?: string[]
}

/** Thrown by providers; the service turns it into an error envelope. */
export class AnalyticsProviderError extends Error {
  readonly code: AnalyticsErrorCode
  readonly retryAfter?: number
  constructor(code: AnalyticsErrorCode, message: string, retryAfter?: number) {
    super(message)
    this.name = 'AnalyticsProviderError'
    this.code = code
    this.retryAfter = retryAfter
  }
}

/**
 * Providers may set this key on returned data when a secondary sub-query failed; the service strips
 * it and sets `partial` on the envelope. A plain property (not a symbol) so it survives the data cache.
 */
export const PARTIAL_KEY = '_partial'

// ---------- Shared value types ----------

export interface ContentRef {
  id: string
  slug: string
  title: string
  /** Filled by the service from the CMS (never by providers). */
  adminUrl?: string
  publicUrl?: string
}

export interface TermRef {
  slug: string
  name: string
}

export interface SeriesPoint {
  /** YYYY-MM-DD (UTC). */
  date: string
  value: number
}

// ---------- Widget results ----------

export interface OverviewTotals {
  pageViews: number
  articleViews: number
  sessions: number
  /** Average engaged seconds per article view (null when there were none). */
  avgEngagedSeconds: number | null
}

export interface Overview {
  current: OverviewTotals
  previous: OverviewTotals
  /** Daily page views over the range. */
  pageViewSeries: SeriesPoint[]
  /** Daily sessions over the range. */
  sessionSeries: SeriesPoint[]
}

export interface TopContentItem {
  content: ContentRef
  views: number
  sessions: number
  avgEngagedSeconds: number | null
  /** Share of all article views in the range (0..1). */
  share: number
}

export interface TopContent {
  items: TopContentItem[]
  totalViews: number
}

export interface TrendingItem {
  content: ContentRef
  views: number
  previousViews: number
  /** (views - previous) / previous; null when previous is 0 ("new"). */
  growth: number | null
  /** (views + 1) / (previous + 1), the ranking key. */
  score: number
}

export interface Trending {
  items: TrendingItem[]
  /** Minimum current views an article needed to qualify. */
  minViews: number
}

export type ScrollMilestone = 25 | 50 | 75 | 100
export const SCROLL_MILESTONES: readonly ScrollMilestone[] = [25, 50, 75, 100]

export interface EngagementItem {
  content: ContentRef
  views: number
  avgEngagedSeconds: number
  avgScrollDepth: number
}

export interface Engagement {
  engagedViews: number
  avgEngagedSeconds: number | null
  medianEngagedSeconds: number | null
  /** 0..100 */
  avgScrollDepth: number | null
  /** Share (0..1) of article views reaching each milestone. */
  milestones: Record<ScrollMilestone, number>
  /** Share (0..1) of article views reaching 75%. */
  readThroughRate: number | null
  /** Most engaging articles (by average engaged time, with a views floor). */
  items: EngagementItem[]
}

export type JourneyNode =
  | { kind: 'content'; content: ContentRef }
  | { kind: 'entry' }
  | { kind: 'exit' }

export interface JourneyStep {
  node: JourneyNode
  count: number
  /** Share (0..1) of the focus article's views. */
  share: number
}

export interface JourneyTransition {
  from: ContentRef
  to: ContentRef
  count: number
}

export interface Journeys {
  focus: ContentRef | null
  focusViews: number
  before: JourneyStep[]
  after: JourneyStep[]
  transitions: JourneyTransition[]
}

export interface RelatedPair {
  a: ContentRef
  b: ContentRef
  coSessions: number
  jaccard: number
  lift: number
}

export interface RelatedItem {
  content: ContentRef
  coSessions: number
  jaccard: number
  lift: number
}

export interface RelatedContent {
  focus: ContentRef | null
  /** Partners of the focus article (empty without a focus). */
  items: RelatedItem[]
  /** Strongest pairs overall (when there is no focus). */
  pairs: RelatedPair[]
}

export const TRAFFIC_SOURCES = ['direct', 'search', 'social', 'referral', 'email', 'campaign'] as const
export type TrafficSource = (typeof TRAFFIC_SOURCES)[number]

export interface TrafficSourceItem {
  source: TrafficSource
  sessions: number
  share: number
}

export interface ReferrerItem {
  host: string
  source: TrafficSource
  sessions: number
}

export interface TrafficSources {
  totalSessions: number
  sources: TrafficSourceItem[]
  referrers: ReferrerItem[]
}

export interface CategoryItem {
  category: TermRef
  views: number
  share: number
  avgEngagedSeconds: number | null
}

export interface PopularCategories {
  items: CategoryItem[]
  totalViews: number
}

export interface InterestItem {
  term: TermRef
  kind: 'category' | 'tag'
  /** Attention-weighted score (minutes, weighted by depth). */
  score: number
  /** score / max score (0..1). */
  relative: number
  sessions: number
  views: number
}

export interface UserInterests {
  categories: InterestItem[]
  tags: InterestItem[]
}

export interface CountryItem {
  /** ISO 3166-1 alpha-2, upper case; "ZZ" for unknown. */
  code: string
  name: string
  sessions: number
  share: number
}

export interface CityItem {
  city: string
  countryCode: string
  sessions: number
}

export interface TrafficLocations {
  totalSessions: number
  countries: CountryItem[]
  cities: CityItem[]
}

export interface AdCreativeRef {
  /** `ad-creatives` document id. */
  id: string
  /** Filled by the service from the CMS; providers return the id here. */
  name: string
  /** Filled by the service. */
  adminUrl?: string
  /** True when the CMS no longer has this creative (the name is then the id). */
  deleted?: boolean
}

/** Counters shared by every ad row. Rates are 0..1, null when the denominator is 0. */
export interface AdStats {
  impressions: number
  clicks: number
  /** clicks / impressions. */
  ctr: number | null
  videoStarts: number
  videoCompletions: number
  /** videoCompletions / videoStarts. */
  completionRate: number | null
}

export interface AdCreativeItem extends AdStats {
  creative: AdCreativeRef
  mediaType: 'image' | 'video'
}

export interface AdPlacementItem extends AdStats {
  /** Placement id, `block:<blockId>`, `inread:<n>` or `interstitial`. */
  placementKey: string
  slotType: string
  region: string
}

export interface AdPerformance {
  totals: AdStats
  /** Sorted by impressions, descending. */
  creatives: AdCreativeItem[]
  /** Sorted by impressions, descending. */
  placements: AdPlacementItem[]
  impressionSeries: SeriesPoint[]
  clickSeries: SeriesPoint[]
}

// ---------- Providers ----------

export interface ProviderStatus {
  configured: boolean
  /** Short reason when not configured. */
  reason?: string
  /** Setup steps when not configured. */
  setup?: string[]
}

export interface WidgetDataMap {
  overview: Overview
  topContent: TopContent
  trending: Trending
  engagement: Engagement
  journeys: Journeys
  related: RelatedContent
  trafficSources: TrafficSources
  categories: PopularCategories
  interests: UserInterests
  locations: TrafficLocations
  adPerformance: AdPerformance
}

export type WidgetKind = keyof WidgetDataMap

/** Provider method for each widget. */
export const WIDGET_METHODS = {
  overview: 'getOverview',
  topContent: 'getTopContent',
  trending: 'getTrending',
  engagement: 'getEngagement',
  journeys: 'getJourneys',
  related: 'getRelatedContent',
  trafficSources: 'getTrafficSources',
  categories: 'getPopularCategories',
  interests: 'getUserInterests',
  locations: 'getTrafficLocations',
  adPerformance: 'getAdPerformance',
} as const satisfies Record<WidgetKind, string>

export type QueryMethod = (typeof WIDGET_METHODS)[WidgetKind]

export interface AnalyticsQueryProvider {
  readonly id: string
  readonly label: string
  status(): ProviderStatus
  getOverview(query: AnalyticsQuery): Promise<Overview>
  getTopContent(query: AnalyticsQuery): Promise<TopContent>
  getTrending(query: AnalyticsQuery): Promise<Trending>
  getEngagement(query: AnalyticsQuery): Promise<Engagement>
  getJourneys(query: AnalyticsQuery): Promise<Journeys>
  getRelatedContent(query: AnalyticsQuery): Promise<RelatedContent>
  getTrafficSources(query: AnalyticsQuery): Promise<TrafficSources>
  getPopularCategories(query: AnalyticsQuery): Promise<PopularCategories>
  getUserInterests(query: AnalyticsQuery): Promise<UserInterests>
  getTrafficLocations(query: AnalyticsQuery): Promise<TrafficLocations>
  getAdPerformance(query: AnalyticsQuery): Promise<AdPerformance>
}

// ---------- Collection ----------

export interface CollectContext {
  /** Visitor IP, only when reliably known (trusted proxy). Used for GeoIP only, never stored by us. */
  ip: string | null
  /** Raw user agent (for the collector's own parsing; may be empty). */
  userAgent: string
  /** Absolute site origin, to build full URLs. */
  origin: string
}

export interface AnalyticsCollector {
  readonly id: string
  /** Whether events would go anywhere. A collector that is not configured silently drops. */
  readonly enabled: boolean
  capture(events: import('./events').CollectedEvent[], context: CollectContext): Promise<void>
}

/** A backend: something that can answer queries, collect events, or both. */
export interface AnalyticsProvider {
  readonly id: string
  readonly query: AnalyticsQueryProvider
  readonly collector: AnalyticsCollector
}
