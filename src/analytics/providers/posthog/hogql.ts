/**
 * HogQL query builders. Pure functions: every value is validated and inlined as an escaped literal
 * (HogQL placeholders are not available to personal-API-key queries in every PostHog version). Every
 * query is bounded by a time window and an explicit LIMIT. Column order is part of each builder's
 * contract (`columns`), which the adapter maps positionally.
 */
import { previousRange } from '../../range'
import type { AnalyticsQuery, AnalyticsRange } from '../../types'

export interface BuiltQuery {
  name: string
  sql: string
  columns: readonly string[]
}

/** Upper bound of rows any helper query may return. */
export const MAX_ROWS = 1000

/** Escapes a string literal for HogQL (backslash and single quote). */
export function str(value: string): string {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
}

const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/
const SAFE_RE = /^[\p{L}\p{N}_-]{1,200}$/u

/** `toDateTime('YYYY-MM-DD HH:MM:SS', 'UTC')` from a validated ISO string. */
export function dt(iso: string): string {
  if (!ISO_RE.test(iso)) throw new Error(`Invalid ISO timestamp: ${iso}`)
  return `toDateTime(${str(iso.slice(0, 19).replace('T', ' '))}, 'UTC')`
}

export function safeValue(value: string): string {
  if (!SAFE_RE.test(value)) throw new Error(`Invalid filter value: ${value}`)
  return value
}

export function int(value: number, min = 1, max = MAX_ROWS): number {
  if (!Number.isFinite(value)) throw new Error('Invalid number')
  return Math.min(max, Math.max(min, Math.round(value)))
}

export function windowWhere(range: AnalyticsRange): string {
  return `timestamp >= ${dt(range.from)} AND timestamp < ${dt(range.to)}`
}

const ARTICLE_EVENTS = `('article_viewed', 'article_engaged', 'article_scroll_depth')`

/**
 * One row per article view: article fields from `article_viewed`, engaged seconds summed over
 * `article_engaged`, depth = max of reported max depth and milestones. Views without an
 * `article_viewed` in the window are dropped.
 */
export function perViewSql(range: AnalyticsRange): string {
  return `SELECT
    toString(properties.view_id) AS view_id,
    anyIf(toString(properties.article_id), event = 'article_viewed') AS article_id,
    anyIf(toString(properties.article_slug), event = 'article_viewed') AS slug,
    anyIf(toString(properties.article_title), event = 'article_viewed') AS title,
    anyIf(toString(properties.article_categories_key), event = 'article_viewed') AS categories_key,
    anyIf(toString(properties.article_tags_key), event = 'article_viewed') AS tags_key,
    anyIf(toString(properties.$session_id), event = 'article_viewed') AS session_id,
    sumIf(ifNull(toFloat(properties.engaged_seconds), 0), event = 'article_engaged') AS seconds,
    max(greatest(ifNull(toFloat(properties.max_scroll_depth), 0), ifNull(toFloat(properties.scroll_depth), 0))) AS depth,
    countIf(event = 'article_viewed') AS viewed
  FROM events
  WHERE event IN ${ARTICLE_EVENTS} AND ${windowWhere(range)}
  GROUP BY view_id
  HAVING viewed > 0`
}

function categoryFilter(query: AnalyticsQuery, column = 'categories_key'): string {
  return query.category ? `position(${column}, ${str(`|${safeValue(query.category)}|`)}) > 0` : '1 = 1'
}

function postFilter(query: AnalyticsQuery, column = 'article_id'): string {
  return query.postId ? `${column} = ${str(safeValue(query.postId))}` : '1 = 1'
}

const splitKey = (column: string) => `arrayJoin(arrayFilter(x -> x != '', splitByChar('|', ${column})))`

// ---------- Overview ----------

export function overviewTotalsQuery(query: AnalyticsQuery): BuiltQuery {
  const prev = previousRange(query.range)
  const from = dt(query.range.from)
  return {
    columns: ['page_views', 'article_views', 'sessions', 'engaged', 'prev_page_views', 'prev_article_views', 'prev_sessions', 'prev_engaged'],
    name: 'site-analytics: overview totals',
    sql: `SELECT
    countIf(event = 'page_viewed' AND timestamp >= ${from}) AS page_views,
    countIf(event = 'article_viewed' AND timestamp >= ${from}) AS article_views,
    uniqIf(properties.$session_id, event = 'page_viewed' AND timestamp >= ${from}) AS sessions,
    sumIf(ifNull(toFloat(properties.engaged_seconds), 0), event = 'article_engaged' AND timestamp >= ${from}) AS engaged,
    countIf(event = 'page_viewed' AND timestamp < ${from}) AS prev_page_views,
    countIf(event = 'article_viewed' AND timestamp < ${from}) AS prev_article_views,
    uniqIf(properties.$session_id, event = 'page_viewed' AND timestamp < ${from}) AS prev_sessions,
    sumIf(ifNull(toFloat(properties.engaged_seconds), 0), event = 'article_engaged' AND timestamp < ${from}) AS prev_engaged
  FROM events
  WHERE event IN ('page_viewed', 'article_viewed', 'article_engaged') AND timestamp >= ${dt(prev.from)} AND timestamp < ${dt(query.range.to)}
  LIMIT 1`,
  }
}

export function overviewSeriesQuery(query: AnalyticsQuery): BuiltQuery {
  return {
    columns: ['day', 'page_views', 'sessions'],
    name: 'site-analytics: overview series',
    sql: `SELECT toString(toDate(toTimeZone(timestamp, 'UTC'))) AS day, count() AS page_views, uniq(properties.$session_id) AS sessions
  FROM events
  WHERE event = 'page_viewed' AND ${windowWhere(query.range)}
  GROUP BY day
  ORDER BY day ASC
  LIMIT 400`,
  }
}

// ---------- Content ----------

export function topContentQuery(query: AnalyticsQuery): BuiltQuery {
  return {
    columns: ['article_id', 'slug', 'title', 'views', 'sessions', 'avg_seconds'],
    name: 'site-analytics: top content',
    sql: `SELECT article_id, any(slug) AS slug, any(title) AS title, count() AS views, uniq(session_id) AS sessions, avg(seconds) AS avg_seconds
  FROM (${perViewSql(query.range)})
  WHERE ${categoryFilter(query)} AND ${postFilter(query)}
  GROUP BY article_id
  ORDER BY views DESC, article_id ASC
  LIMIT ${int(query.limit, 1, 50)}`,
  }
}

export function totalArticleViewsQuery(query: AnalyticsQuery): BuiltQuery {
  return {
    columns: ['views'],
    name: 'site-analytics: total article views',
    sql: `SELECT count() AS views
  FROM events
  WHERE event = 'article_viewed' AND ${windowWhere(query.range)} AND ${categoryFilter(query, 'toString(properties.article_categories_key)')}
  LIMIT 1`,
  }
}

export function trendingQuery(query: AnalyticsQuery, minViews: number): BuiltQuery {
  const prev = previousRange(query.range)
  const from = dt(query.range.from)
  return {
    columns: ['article_id', 'slug', 'title', 'views', 'previous_views'],
    name: 'site-analytics: trending',
    sql: `SELECT
    toString(properties.article_id) AS article_id,
    argMax(toString(properties.article_slug), timestamp) AS slug,
    argMax(toString(properties.article_title), timestamp) AS title,
    countIf(timestamp >= ${from}) AS views,
    countIf(timestamp < ${from}) AS previous_views
  FROM events
  WHERE event = 'article_viewed' AND timestamp >= ${dt(prev.from)} AND timestamp < ${dt(query.range.to)}
    AND ${categoryFilter(query, 'toString(properties.article_categories_key)')}
  GROUP BY article_id
  HAVING views >= ${int(minViews, 0, 1_000_000)} AND views > previous_views
  ORDER BY (views + 1) / (previous_views + 1) DESC, views DESC
  LIMIT ${int(query.limit, 1, 50)}`,
  }
}

// ---------- Engagement ----------

export function engagementSummaryQuery(query: AnalyticsQuery): BuiltQuery {
  return {
    columns: ['views', 'engaged_views', 'avg_seconds', 'median_seconds', 'avg_depth', 'm25', 'm50', 'm75', 'm100'],
    name: 'site-analytics: engagement summary',
    sql: `SELECT
    count() AS views,
    countIf(seconds > 0) AS engaged_views,
    avg(seconds) AS avg_seconds,
    median(seconds) AS median_seconds,
    avg(depth) AS avg_depth,
    countIf(depth >= 25) / count() AS m25,
    countIf(depth >= 50) / count() AS m50,
    countIf(depth >= 75) / count() AS m75,
    countIf(depth >= 100) / count() AS m100
  FROM (${perViewSql(query.range)})
  WHERE ${categoryFilter(query)} AND ${postFilter(query)}
  LIMIT 1`,
  }
}

export function engagementItemsQuery(query: AnalyticsQuery, minViews: number): BuiltQuery {
  return {
    columns: ['article_id', 'slug', 'title', 'views', 'avg_seconds', 'avg_depth'],
    name: 'site-analytics: engagement by article',
    sql: `SELECT article_id, any(slug) AS slug, any(title) AS title, count() AS views, avg(seconds) AS avg_seconds, avg(depth) AS avg_depth
  FROM (${perViewSql(query.range)})
  WHERE ${categoryFilter(query)}
  GROUP BY article_id
  HAVING views >= ${int(minViews, 0, 1_000_000)}
  ORDER BY avg_seconds DESC
  LIMIT ${int(query.limit, 1, 50)}`,
  }
}

// ---------- Journeys ----------

/** Article views per session in order, with the previous and next article id ('' = none). */
function sequenceSql(range: AnalyticsRange): string {
  return `SELECT article_id, session_id, slug, title,
      lagInFrame(article_id, 1, '') OVER (PARTITION BY session_id ORDER BY ts ASC ROWS BETWEEN 1 PRECEDING AND CURRENT ROW) AS prev_id,
      leadInFrame(article_id, 1, '') OVER (PARTITION BY session_id ORDER BY ts ASC ROWS BETWEEN CURRENT ROW AND 1 FOLLOWING) AS next_id
    FROM (
      SELECT toString(properties.article_id) AS article_id, toString(properties.$session_id) AS session_id,
        toString(properties.article_slug) AS slug, toString(properties.article_title) AS title, timestamp AS ts
      FROM events
      WHERE event = 'article_viewed' AND ${windowWhere(range)}
    )`
}

export function journeyQuery(query: AnalyticsQuery, focusId: string): BuiltQuery {
  return {
    columns: ['prev_id', 'next_id', 'views'],
    name: 'site-analytics: journeys for article',
    sql: `SELECT prev_id, next_id, count() AS views
  FROM (${sequenceSql(query.range)})
  WHERE article_id = ${str(safeValue(focusId))}
  GROUP BY prev_id, next_id
  ORDER BY views DESC
  LIMIT ${MAX_ROWS}`,
  }
}

export function transitionsQuery(query: AnalyticsQuery): BuiltQuery {
  return {
    columns: ['from_id', 'to_id', 'transitions'],
    name: 'site-analytics: article transitions',
    sql: `SELECT article_id AS from_id, next_id AS to_id, count() AS transitions
  FROM (${sequenceSql(query.range)})
  WHERE next_id != '' AND next_id != article_id
  GROUP BY from_id, to_id
  ORDER BY transitions DESC
  LIMIT ${int(query.limit, 1, 50)}`,
  }
}

/** Latest slug/title per article id seen in the window (labels for journey and related rows). */
export function articleLabelsQuery(query: AnalyticsQuery, ids: string[]): BuiltQuery {
  const list = ids.slice(0, 200).map((id) => str(safeValue(id))).join(', ') || "''"
  return {
    columns: ['article_id', 'slug', 'title'],
    name: 'site-analytics: article labels',
    sql: `SELECT toString(properties.article_id) AS article_id, argMax(toString(properties.article_slug), timestamp) AS slug, argMax(toString(properties.article_title), timestamp) AS title
  FROM events
  WHERE event = 'article_viewed' AND ${windowWhere(query.range)} AND toString(properties.article_id) IN (${list})
  GROUP BY article_id
  LIMIT ${MAX_ROWS}`,
  }
}

// ---------- Related (co-reading) ----------

function sessionArticlesSql(range: AnalyticsRange): string {
  return `SELECT DISTINCT toString(properties.$session_id) AS session_id, toString(properties.article_id) AS article_id
    FROM events
    WHERE event = 'article_viewed' AND ${windowWhere(range)}`
}

export function coReadingQuery(query: AnalyticsQuery): BuiltQuery {
  const pairFilter = query.postId ? `a.article_id = ${str(safeValue(query.postId))} AND b.article_id != a.article_id` : 'a.article_id < b.article_id'
  return {
    columns: ['a_id', 'b_id', 'co_sessions'],
    name: 'site-analytics: co-reading pairs',
    sql: `SELECT a.article_id AS a_id, b.article_id AS b_id, count() AS co_sessions
  FROM (${sessionArticlesSql(query.range)}) AS a
  INNER JOIN (${sessionArticlesSql(query.range)}) AS b ON a.session_id = b.session_id
  WHERE ${pairFilter}
  GROUP BY a_id, b_id
  HAVING co_sessions >= 2
  ORDER BY co_sessions DESC
  LIMIT 200`,
  }
}

export function articleSessionsQuery(query: AnalyticsQuery): BuiltQuery {
  return {
    columns: ['article_id', 'slug', 'title', 'sessions', 'total_sessions'],
    name: 'site-analytics: sessions per article',
    sql: `SELECT toString(properties.article_id) AS article_id,
      argMax(toString(properties.article_slug), timestamp) AS slug,
      argMax(toString(properties.article_title), timestamp) AS title,
      uniq(properties.$session_id) AS sessions,
      (SELECT uniq(properties.$session_id) FROM events WHERE event = 'article_viewed' AND ${windowWhere(query.range)}) AS total_sessions
  FROM events
  WHERE event = 'article_viewed' AND ${windowWhere(query.range)}
  GROUP BY article_id
  ORDER BY sessions DESC
  LIMIT ${MAX_ROWS}`,
  }
}

// ---------- Traffic ----------

export function trafficSourcesQuery(query: AnalyticsQuery): BuiltQuery {
  return {
    columns: ['source', 'host', 'sessions'],
    name: 'site-analytics: traffic sources',
    sql: `SELECT source, host, count() AS sessions
  FROM (
    SELECT properties.$session_id AS session_id,
      argMin(ifNull(toString(properties.traffic_source), 'direct'), timestamp) AS source,
      argMin(ifNull(toString(properties.referrer_host), ''), timestamp) AS host
    FROM events
    WHERE event = 'page_viewed' AND ${windowWhere(query.range)}
    GROUP BY session_id
  )
  GROUP BY source, host
  ORDER BY sessions DESC
  LIMIT ${MAX_ROWS}`,
  }
}

export function locationsQuery(query: AnalyticsQuery): BuiltQuery {
  return {
    columns: ['country_code', 'country_name', 'city', 'sessions'],
    name: 'site-analytics: locations',
    sql: `SELECT country_code, any(country_name) AS country_name, city, count() AS sessions
  FROM (
    SELECT properties.$session_id AS session_id,
      argMin(ifNull(toString(properties.$geoip_country_code), ''), timestamp) AS country_code,
      argMin(ifNull(toString(properties.$geoip_country_name), ''), timestamp) AS country_name,
      argMin(ifNull(toString(properties.$geoip_city_name), ''), timestamp) AS city
    FROM events
    WHERE event = 'page_viewed' AND ${windowWhere(query.range)}
    GROUP BY session_id
  )
  GROUP BY country_code, city
  ORDER BY sessions DESC
  LIMIT ${MAX_ROWS}`,
  }
}

// ---------- Taxonomy ----------

export function categoriesQuery(query: AnalyticsQuery): BuiltQuery {
  const filter = query.category ? `WHERE category = ${str(safeValue(query.category))}` : ''
  return {
    columns: ['category', 'views', 'avg_seconds'],
    name: 'site-analytics: popular categories',
    sql: `SELECT category, count() AS views, avg(seconds) AS avg_seconds
  FROM (SELECT ${splitKey('categories_key')} AS category, seconds FROM (${perViewSql(query.range)}))
  ${filter}
  GROUP BY category
  ORDER BY views DESC
  LIMIT ${int(query.limit, 1, 50)}`,
  }
}

/** Interest score per term: Σ min(seconds, 600)/60 × (0.5 + depth/200). */
export function interestsQuery(query: AnalyticsQuery, kind: 'category' | 'tag'): BuiltQuery {
  const key = kind === 'category' ? 'categories_key' : 'tags_key'
  return {
    columns: ['term', 'score', 'sessions', 'views'],
    name: `site-analytics: interests by ${kind}`,
    sql: `SELECT term, sum(least(seconds, 600) / 60 * (0.5 + depth / 200)) AS score, uniq(session_id) AS sessions, count() AS views
  FROM (SELECT ${splitKey(key)} AS term, seconds, depth, session_id FROM (${perViewSql(query.range)}) WHERE ${categoryFilter(query)})
  GROUP BY term
  ORDER BY score DESC
  LIMIT ${int(query.limit, 1, 50)}`,
  }
}

// ---------- Custom ads ----------

const AD_EVENTS = `('ad_impression', 'ad_click', 'ad_video_start', 'ad_video_complete')`
const AD_COUNTS = `countIf(event = 'ad_impression') AS impressions,
    countIf(event = 'ad_click') AS clicks,
    countIf(event = 'ad_video_start') AS video_starts,
    countIf(event = 'ad_video_complete') AS video_completions`

/** Counters per creative (most shown first). Names are joined from the CMS by the service. */
export function adCreativesQuery(query: AnalyticsQuery): BuiltQuery {
  return {
    columns: ['creative_id', 'media_type', 'impressions', 'clicks', 'video_starts', 'video_completions'],
    name: 'site-analytics: ad creatives',
    sql: `SELECT toString(properties.ad_creative_id) AS creative_id,
    argMax(toString(properties.ad_media_type), timestamp) AS media_type,
    ${AD_COUNTS}
  FROM events
  WHERE event IN ${AD_EVENTS} AND ${windowWhere(query.range)}
  GROUP BY creative_id
  ORDER BY impressions DESC, creative_id ASC
  LIMIT 200`,
  }
}

/** One row with the counters of the whole window (the per-creative list is cut at 200 rows, so totals cannot be summed from it). */
export function adTotalsQuery(query: AnalyticsQuery): BuiltQuery {
  return {
    columns: ['impressions', 'clicks', 'video_starts', 'video_completions'],
    name: 'site-analytics: ad totals',
    sql: `SELECT ${AD_COUNTS}
  FROM events
  WHERE event IN ${AD_EVENTS} AND ${windowWhere(query.range)}
  LIMIT 1`,
  }
}

/** Counters per placement (placement key, slot type, region). */
export function adPlacementsQuery(query: AnalyticsQuery): BuiltQuery {
  return {
    columns: ['placement_key', 'slot_type', 'region', 'impressions', 'clicks', 'video_starts', 'video_completions'],
    name: 'site-analytics: ad placements',
    sql: `SELECT toString(properties.ad_placement_key) AS placement_key,
    toString(properties.ad_slot_type) AS slot_type,
    toString(properties.ad_region) AS region,
    ${AD_COUNTS}
  FROM events
  WHERE event IN ${AD_EVENTS} AND ${windowWhere(query.range)}
  GROUP BY placement_key, slot_type, region
  ORDER BY impressions DESC, placement_key ASC
  LIMIT 200`,
  }
}

export function adSeriesQuery(query: AnalyticsQuery): BuiltQuery {
  return {
    columns: ['day', 'impressions', 'clicks'],
    name: 'site-analytics: ad series',
    sql: `SELECT toString(toDate(toTimeZone(timestamp, 'UTC'))) AS day,
    countIf(event = 'ad_impression') AS impressions,
    countIf(event = 'ad_click') AS clicks
  FROM events
  WHERE event IN ('ad_impression', 'ad_click') AND ${windowWhere(query.range)}
  GROUP BY day
  ORDER BY day ASC
  LIMIT 400`,
  }
}
