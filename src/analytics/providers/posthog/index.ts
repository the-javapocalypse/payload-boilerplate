/**
 * PostHog adapter: the only place that knows PostHog. Collection maps our events to /batch/ (mapping.ts);
 * reporting runs HogQL (hogql.ts) through the Query API (http.ts) and maps rows to domain types.
 */
import { countryName } from '../../countries'
import { adStats, emptyData, trendingFloor, zeroAdStats } from '../../empty'
import { rangeDays } from '../../range'
import {
  PARTIAL_KEY,
  TRAFFIC_SOURCES,
  type AnalyticsProvider,
  type AnalyticsQuery,
  type AnalyticsQueryProvider,
  type ContentRef,
  type JourneyStep,
  type TrafficSource,
} from '../../types'
import { canCapture, parsePosthogConfig, posthogQueryStatus, type PosthogConfig } from './config'
import * as Q from './hogql'
import { createLimiter, MAX_CONCURRENT_QUERIES, runHogQL, sendBatch, type FetchLike } from './http'
import { toPosthogItem } from './mapping'

type Row = Record<string, unknown>

export const num = (value: unknown): number => {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
  return Number.isFinite(n) ? n : 0
}
const numOrNull = (value: unknown): number | null => (value === null || value === undefined || value === '' ? null : Number.isFinite(Number(value)) ? Number(value) : null)
const text = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
const round1 = (n: number) => Math.round(n * 10) / 10

export function toRows(columns: readonly string[], results: unknown[][]): Row[] {
  return results.map((values) => Object.fromEntries(columns.map((column, i) => [column, values[i]])))
}

const contentRef = (id: unknown, slug: unknown, title: unknown): ContentRef => {
  const key = text(id)
  return { id: key, slug: text(slug) || key, title: text(title) || `Article ${key}` }
}

const isSource = (value: string): value is TrafficSource => (TRAFFIC_SOURCES as readonly string[]).includes(value)

export interface PosthogProviderOptions {
  config?: PosthogConfig
  fetch?: FetchLike
  logger?: { error: (msg: string) => void }
}

export function createPosthogProvider(options: PosthogProviderOptions = {}): AnalyticsProvider {
  const config = options.config ?? parsePosthogConfig()
  const fetchImpl = options.fetch ?? ((input, init) => fetch(input, init))
  const limit = createLimiter(MAX_CONCURRENT_QUERIES)

  async function run(built: Q.BuiltQuery): Promise<Row[]> {
    const results = await limit(() => runHogQL(config, { name: built.name, sql: built.sql }, fetchImpl))
    return toRows(built.columns, results)
  }

  async function labels(q: AnalyticsQuery, ids: string[]): Promise<Map<string, ContentRef>> {
    const unique = [...new Set(ids.filter(Boolean))]
    if (!unique.length) return new Map()
    try {
      const rows = await run(Q.articleLabelsQuery(q, unique))
      return new Map(rows.map((r) => [text(r.article_id), contentRef(r.article_id, r.slug, r.title)]))
    } catch {
      // Labels are cosmetic: the service fills titles from the CMS anyway.
      return new Map()
    }
  }
  const refOf = (map: Map<string, ContentRef>, id: string) => map.get(id) ?? contentRef(id, '', '')

  const query: AnalyticsQueryProvider = {
    id: 'posthog',
    label: 'PostHog',
    status: () => posthogQueryStatus(config),

    async getOverview(q) {
      const [totalsRows, series] = await Promise.all([
        run(Q.overviewTotalsQuery(q)),
        run(Q.overviewSeriesQuery(q)).catch(() => null),
      ])
      const t = totalsRows[0] ?? {}
      const totals = (prefix: '' | 'prev_') => {
        const articleViews = num(t[`${prefix}article_views`])
        return {
          articleViews,
          avgEngagedSeconds: articleViews ? round1(num(t[`${prefix}engaged`]) / articleViews) : null,
          pageViews: num(t[`${prefix}page_views`]),
          sessions: num(t[`${prefix}sessions`]),
        }
      }
      const byDay = new Map((series ?? []).map((r) => [text(r.day), r]))
      const days = rangeDays(q.range)
      return {
        current: totals(''),
        pageViewSeries: days.map((date) => ({ date, value: num(byDay.get(date)?.page_views) })),
        previous: totals('prev_'),
        sessionSeries: days.map((date) => ({ date, value: num(byDay.get(date)?.sessions) })),
        ...(series ? {} : { [PARTIAL_KEY]: true }),
      }
    },

    async getTopContent(q) {
      const [rows, totals] = await Promise.all([run(Q.topContentQuery(q)), run(Q.totalArticleViewsQuery(q)).catch(() => null)])
      const sumViews = rows.reduce((acc, r) => acc + num(r.views), 0)
      const totalViews = totals ? Math.max(num(totals[0]?.views), sumViews) : sumViews
      return {
        items: rows.map((r) => ({
          avgEngagedSeconds: numOrNull(r.avg_seconds) === null ? null : Math.round(num(r.avg_seconds)),
          content: contentRef(r.article_id, r.slug, r.title),
          sessions: num(r.sessions),
          share: totalViews ? num(r.views) / totalViews : 0,
          views: num(r.views),
        })),
        totalViews,
        ...(totals ? {} : { [PARTIAL_KEY]: true }),
      }
    },

    async getTrending(q) {
      const minViews = trendingFloor(q.range.days)
      const rows = await run(Q.trendingQuery(q, minViews))
      return {
        items: rows.map((r) => {
          const views = num(r.views)
          const previousViews = num(r.previous_views)
          return {
            content: contentRef(r.article_id, r.slug, r.title),
            growth: previousViews ? (views - previousViews) / previousViews : null,
            previousViews,
            score: (views + 1) / (previousViews + 1),
            views,
          }
        }),
        minViews,
      }
    },

    async getEngagement(q) {
      const minViews = trendingFloor(q.range.days)
      const [summaryRows, items] = await Promise.all([
        run(Q.engagementSummaryQuery(q)),
        run(Q.engagementItemsQuery(q, minViews)).catch(() => null),
      ])
      const s = summaryRows[0]
      if (!s || !num(s.views)) return { ...emptyData('engagement', q), ...(items ? {} : { [PARTIAL_KEY]: true }) }
      const share = (key: string) => Math.round(num(s[key]) * 1000) / 1000
      return {
        avgEngagedSeconds: round1(num(s.avg_seconds)),
        avgScrollDepth: round1(num(s.avg_depth)),
        engagedViews: num(s.engaged_views),
        items: (items ?? []).map((r) => ({
          avgEngagedSeconds: Math.round(num(r.avg_seconds)),
          avgScrollDepth: Math.round(num(r.avg_depth)),
          content: contentRef(r.article_id, r.slug, r.title),
          views: num(r.views),
        })),
        medianEngagedSeconds: Math.round(num(s.median_seconds)),
        milestones: { 25: share('m25'), 50: share('m50'), 75: share('m75'), 100: share('m100') },
        readThroughRate: share('m75'),
        ...(items ? {} : { [PARTIAL_KEY]: true }),
      }
    },

    async getJourneys(q) {
      let focusId = q.postId
      if (!focusId) {
        const top = await run(Q.topContentQuery({ ...q, category: undefined, limit: 1, postId: undefined }))
        focusId = top[0] ? text(top[0].article_id) : undefined
      }
      const [steps, transitions] = await Promise.all([
        focusId ? run(Q.journeyQuery(q, focusId)) : Promise.resolve([]),
        run(Q.transitionsQuery(q)).catch(() => null),
      ])
      const before = new Map<string, number>()
      const after = new Map<string, number>()
      let focusViews = 0
      for (const r of steps) {
        const n = num(r.views)
        focusViews += n
        const prev = text(r.prev_id) === focusId ? '' : text(r.prev_id)
        const next = text(r.next_id) === focusId ? '' : text(r.next_id)
        before.set(prev, (before.get(prev) ?? 0) + n)
        after.set(next, (after.get(next) ?? 0) + n)
      }
      const ids = [focusId ?? '', ...before.keys(), ...after.keys(), ...(transitions ?? []).flatMap((t) => [text(t.from_id), text(t.to_id)])]
      const names = await labels(q, ids)
      const toSteps = (map: Map<string, number>, edge: 'entry' | 'exit'): JourneyStep[] =>
        [...map.entries()]
          .map(([id, count]): JourneyStep => ({
            count,
            node: id ? { content: refOf(names, id), kind: 'content' } : { kind: edge },
            share: focusViews ? count / focusViews : 0,
          }))
          .sort((a, b) => b.count - a.count)
          .slice(0, q.limit)
      return {
        after: toSteps(after, 'exit'),
        before: toSteps(before, 'entry'),
        focus: focusId ? refOf(names, focusId) : null,
        focusViews,
        transitions: (transitions ?? []).map((t) => ({ count: num(t.transitions), from: refOf(names, text(t.from_id)), to: refOf(names, text(t.to_id)) })),
        ...(transitions ? {} : { [PARTIAL_KEY]: true }),
      }
    },

    async getRelatedContent(q) {
      const [pairs, perArticle] = await Promise.all([run(Q.coReadingQuery(q)), run(Q.articleSessionsQuery(q))])
      const sessions = new Map(perArticle.map((r) => [text(r.article_id), num(r.sessions)]))
      const names = new Map(perArticle.map((r) => [text(r.article_id), contentRef(r.article_id, r.slug, r.title)]))
      const total = num(perArticle[0]?.total_sessions)
      const scored = pairs.map((r) => {
        const a = text(r.a_id)
        const b = text(r.b_id)
        const co = num(r.co_sessions)
        const sa = sessions.get(a) ?? co
        const sb = sessions.get(b) ?? co
        return {
          a,
          b,
          coSessions: co,
          jaccard: Math.round((co / Math.max(1, sa + sb - co)) * 1000) / 1000,
          lift: total ? round1((co * total) / Math.max(1, sa * sb)) : 0,
        }
      })
      scored.sort((x, y) => y.jaccard - x.jaccard || y.coSessions - x.coSessions)
      if (q.postId) {
        return {
          focus: refOf(names, q.postId),
          items: scored.slice(0, q.limit).map((p) => ({ coSessions: p.coSessions, content: refOf(names, p.b), jaccard: p.jaccard, lift: p.lift })),
          pairs: [],
        }
      }
      return {
        focus: null,
        items: [],
        pairs: scored.slice(0, q.limit).map((p) => ({ a: refOf(names, p.a), b: refOf(names, p.b), coSessions: p.coSessions, jaccard: p.jaccard, lift: p.lift })),
      }
    },

    async getTrafficSources(q) {
      const rows = await run(Q.trafficSourcesQuery(q))
      const bySource = new Map<TrafficSource, number>()
      const byHost = new Map<string, { sessions: number; source: TrafficSource }>()
      let total = 0
      for (const r of rows) {
        const raw = text(r.source)
        const source: TrafficSource = isSource(raw) ? raw : 'direct'
        const n = num(r.sessions)
        total += n
        bySource.set(source, (bySource.get(source) ?? 0) + n)
        const host = text(r.host)
        if (host) {
          const entry = byHost.get(host) ?? { sessions: 0, source }
          entry.sessions += n
          byHost.set(host, entry)
        }
      }
      return {
        referrers: [...byHost.entries()]
          .map(([host, v]) => ({ host, sessions: v.sessions, source: v.source }))
          .sort((a, b) => b.sessions - a.sessions)
          .slice(0, q.limit),
        sources: [...bySource.entries()]
          .map(([source, sessions]) => ({ sessions, share: total ? sessions / total : 0, source }))
          .sort((a, b) => b.sessions - a.sessions),
        totalSessions: total,
      }
    },

    async getPopularCategories(q) {
      const rows = await run(Q.categoriesQuery(q))
      const totalViews = rows.reduce((acc, r) => acc + num(r.views), 0)
      return {
        items: rows.map((r) => ({
          avgEngagedSeconds: numOrNull(r.avg_seconds) === null ? null : Math.round(num(r.avg_seconds)),
          category: { name: text(r.category), slug: text(r.category) },
          share: totalViews ? num(r.views) / totalViews : 0,
          views: num(r.views),
        })),
        totalViews,
      }
    },

    async getUserInterests(q) {
      const [cats, tags] = await Promise.all([run(Q.interestsQuery(q, 'category')), run(Q.interestsQuery(q, 'tag')).catch(() => null)])
      const map = (rows: Row[], kind: 'category' | 'tag') => {
        const max = Math.max(0, ...rows.map((r) => num(r.score))) || 1
        return rows.map((r) => ({
          kind,
          relative: num(r.score) / max,
          score: Math.round(num(r.score)),
          sessions: num(r.sessions),
          term: { name: text(r.term), slug: text(r.term) },
          views: num(r.views),
        }))
      }
      return { categories: map(cats, 'category'), tags: map(tags ?? [], 'tag'), ...(tags ? {} : { [PARTIAL_KEY]: true }) }
    },

    async getAdPerformance(q) {
      const [creativeRows, placementRows, series] = await Promise.all([
        run(Q.adCreativesQuery(q)),
        run(Q.adPlacementsQuery(q)).catch(() => null),
        run(Q.adSeriesQuery(q)).catch(() => null),
      ])
      const counts = (r: Row) => ({
        clicks: num(r.clicks),
        impressions: num(r.impressions),
        videoCompletions: num(r.video_completions),
        videoStarts: num(r.video_starts),
      })
      const totals = { clicks: 0, impressions: 0, videoCompletions: 0, videoStarts: 0 }
      for (const r of creativeRows) {
        const c = counts(r)
        totals.clicks += c.clicks
        totals.impressions += c.impressions
        totals.videoCompletions += c.videoCompletions
        totals.videoStarts += c.videoStarts
      }
      const byDay = new Map((series ?? []).map((r) => [text(r.day), r]))
      const days = rangeDays(q.range)
      return {
        clickSeries: days.map((date) => ({ date, value: num(byDay.get(date)?.clicks) })),
        creatives: creativeRows.slice(0, 50).map((r) => ({
          ...adStats(counts(r)),
          creative: { id: text(r.creative_id), name: text(r.creative_id) },
          mediaType: text(r.media_type) === 'video' ? ('video' as const) : ('image' as const),
        })),
        impressionSeries: days.map((date) => ({ date, value: num(byDay.get(date)?.impressions) })),
        placements: (placementRows ?? []).slice(0, 50).map((r) => ({
          ...adStats(counts(r)),
          placementKey: text(r.placement_key),
          region: text(r.region),
          slotType: text(r.slot_type),
        })),
        totals: creativeRows.length ? adStats(totals) : zeroAdStats(),
        ...(placementRows && series ? {} : { [PARTIAL_KEY]: true }),
      }
    },

    async getTrafficLocations(q) {
      const rows = await run(Q.locationsQuery(q))
      const countries = new Map<string, { name: string; sessions: number }>()
      const cities = new Map<string, { city: string; countryCode: string; sessions: number }>()
      let total = 0
      for (const r of rows) {
        const code = text(r.country_code).toUpperCase() || 'ZZ'
        const n = num(r.sessions)
        total += n
        const country = countries.get(code) ?? { name: text(r.country_name) || countryName(code), sessions: 0 }
        country.sessions += n
        countries.set(code, country)
        const city = text(r.city)
        if (city) {
          const key = `${code}|${city}`
          const entry = cities.get(key) ?? { city, countryCode: code, sessions: 0 }
          entry.sessions += n
          cities.set(key, entry)
        }
      }
      return {
        cities: [...cities.values()].sort((a, b) => b.sessions - a.sessions).slice(0, q.limit),
        countries: [...countries.entries()]
          .map(([code, c]) => ({ code, name: c.name, sessions: c.sessions, share: total ? c.sessions / total : 0 }))
          .sort((a, b) => b.sessions - a.sessions)
          .slice(0, q.limit),
        totalSessions: total,
      }
    },
  }

  return {
    collector: {
      async capture(events, context) {
        if (!canCapture(config)) return
        try {
          await sendBatch(config, events.map((event) => toPosthogItem(event, context)), fetchImpl)
        } catch (error) {
          options.logger?.error(`[analytics] PostHog capture failed: ${(error as Error).message}`)
          throw error
        }
      },
      enabled: canCapture(config),
      id: 'posthog',
    },
    id: 'posthog',
    query,
  }
}
