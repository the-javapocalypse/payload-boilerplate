/**
 * `demo`: deterministic, realistic sample data built from the real posts and categories, so the dashboard
 * can be reviewed without an analytics account. No network, nothing stored. Numbers depend only on the
 * article ids/dates and the day, so they are stable within a day and consistent across widgets
 * (the current and previous periods come from the same daily model, which makes "trending" meaningful).
 */
import type { ContentDirectory, ContentRecord } from '../content'
import { adStats, trendingFloor, zeroAdStats } from '../empty'
import { previousRange, rangeDays } from '../range'
import { countryName } from '../countries'
import type {
  AnalyticsProvider,
  AnalyticsQuery,
  AnalyticsQueryProvider,
  AnalyticsRange,
  ContentRef,
  Engagement,
  InterestItem,
  JourneyStep,
  ScrollMilestone,
  TermRef,
  TrafficSource,
} from '../types'

const DAY_MS = 24 * 60 * 60 * 1000

/** FNV-1a 32-bit. */
export function hash(input: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** Deterministic number in [0, 1) for the given parts. */
export function unit(...parts: (number | string)[]): number {
  let x = hash(parts.join('|')) || 1
  // xorshift32 to spread nearby hashes
  x ^= x << 13
  x ^= x >>> 17
  x ^= x << 5
  return (x >>> 0) / 4294967296
}

const ref = (a: ContentRecord): ContentRef => ({ id: a.id, slug: a.slug, title: a.title })
const round1 = (n: number) => Math.round(n * 10) / 10
const sum = (values: number[]) => values.reduce((acc, v) => acc + v, 0)

interface ArticleStats {
  article: ContentRecord
  views: number
  sessions: number
  engaged: number
  depth: number
}

const COUNTRIES: [string, number][] = [
  ['GB', 30], ['US', 22], ['DE', 8], ['FR', 6], ['NL', 5], ['IE', 4], ['CA', 4], ['ES', 3.5], ['AU', 3], ['SE', 2.5],
  ['IT', 2.2], ['PT', 2], ['DK', 1.6], ['CH', 1.5], ['IN', 1.4], ['JP', 1.1], ['BR', 1], ['ZA', 0.8],
]
const CITIES: [string, string, number][] = [
  ['London', 'GB', 14], ['New York', 'US', 6], ['Manchester', 'GB', 4], ['Berlin', 'DE', 3.5], ['Paris', 'FR', 3.2],
  ['Amsterdam', 'NL', 3], ['Dublin', 'IE', 2.8], ['San Francisco', 'US', 2.6], ['Edinburgh', 'GB', 2.4], ['Toronto', 'CA', 2.2],
  ['Bristol', 'GB', 2], ['Lisbon', 'PT', 1.8], ['Barcelona', 'ES', 1.7], ['Stockholm', 'SE', 1.5], ['Sydney', 'AU', 1.5],
  ['Chicago', 'US', 1.4], ['Munich', 'DE', 1.3], ['Copenhagen', 'DK', 1.1],
]
const SOURCES: [TrafficSource, number][] = [
  ['direct', 34], ['search', 31], ['social', 16], ['referral', 12], ['email', 5], ['campaign', 2],
]
const REFERRERS: [string, TrafficSource, number][] = [
  ['google.com', 'search', 26], ['duckduckgo.com', 'search', 4], ['bing.com', 'search', 2.5], ['linkedin.com', 'social', 6],
  ['news.ycombinator.com', 'social', 4.5], ['reddit.com', 'social', 3], ['x.com', 'social', 2.5], ['bsky.app', 'social', 1.5],
  ['substack.com', 'referral', 3.5], ['medium.com', 'referral', 2.2], ['github.com', 'referral', 1.6], ['mail.google.com', 'email', 2],
]

export function createDemoProvider(options: { content: ContentDirectory; now?: () => number }): AnalyticsProvider {
  const now = options.now ?? (() => Date.now())
  const today = () => Math.floor(now() / DAY_MS)

  /** Daily article views from a stable model: popularity, momentum, weekday, launch boost, noise. */
  function dailyViews(article: ContentRecord, dayIndex: number, rank: number): number {
    // Every article is treated as available for the whole range (a young demo site would otherwise show
    // nothing but "New"); a recent publish date only adds a launch boost.
    const published = article.publishedAt ? Math.floor(Date.parse(article.publishedAt) / DAY_MS) : -Infinity
    const base = 3 + 55 / Math.pow(rank + 1, 0.8)
    const trend = (unit(article.id, 'trend') - 0.4) * 1.6
    const momentum = Math.exp(Math.max(-1.5, Math.min(1.5, (trend * (dayIndex - today())) / 30)))
    const weekday = [0.72, 1.05, 1.1, 1.08, 1.04, 0.95, 0.7][((dayIndex % 7) + 7 + 4) % 7]
    const sincePublish = dayIndex - published
    const launch = sincePublish >= 0 && sincePublish < 6 ? 2.4 - sincePublish * 0.25 : 1
    const noise = 0.7 + 0.6 * unit(article.id, dayIndex)
    return Math.round(base * momentum * weekday * launch * noise)
  }

  async function articles(query: AnalyticsQuery): Promise<ContentRecord[]> {
    const all = await options.content.listArticles()
    return query.category ? all.filter((a) => a.categories.some((c) => c.slug === query.category)) : all
  }

  /** Stable popularity rank by id (independent of the filter). */
  async function ranks(): Promise<Map<string, number>> {
    const all = await options.content.listArticles()
    const order = [...all].sort((a, b) => unit(a.id, 'rank') - unit(b.id, 'rank'))
    return new Map(order.map((a, i) => [a.id, i]))
  }

  function dayIndexes(range: AnalyticsRange): number[] {
    return rangeDays(range).map((d) => Math.floor(Date.parse(d) / DAY_MS))
  }

  async function stats(query: AnalyticsQuery, range: AnalyticsRange = query.range): Promise<ArticleStats[]> {
    const [list, rank] = await Promise.all([articles(query), ranks()])
    const days = dayIndexes(range)
    return list.map((article) => {
      const views = sum(days.map((d) => dailyViews(article, d, rank.get(article.id) ?? 0)))
      return {
        article,
        depth: 42 + 46 * unit(article.id, 'depth'),
        engaged: 45 + 210 * unit(article.id, 'engaged'),
        sessions: Math.round(views * (0.74 + 0.12 * unit(article.id, 'sessions'))),
        views,
      }
    })
  }

  const byViews = (list: ArticleStats[]) => [...list].sort((a, b) => b.views - a.views || a.article.id.localeCompare(b.article.id))

  function weightedAvg(list: ArticleStats[], pick: (s: ArticleStats) => number): number | null {
    const total = sum(list.map((s) => s.views))
    return total ? round1(sum(list.map((s) => pick(s) * s.views)) / total) : null
  }

  function shared(a: TermRef[], b: TermRef[]): number {
    return a.filter((t) => b.some((u) => u.slug === t.slug)).length
  }

  function affinity(a: ContentRecord, b: ContentRecord): number {
    const pair = [a.id, b.id].sort().join(':')
    return (shared(a.categories, b.categories) * 2 + shared(a.tags, b.tags) + 0.4) * (0.5 + unit(pair, 'aff'))
  }

  async function totalSessions(query: AnalyticsQuery): Promise<{ perDay: { date: string; pageViews: number; sessions: number }[]; total: number }> {
    const [all, rank] = await Promise.all([articles(query), ranks()])
    const perDay = rangeDays(query.range).map((date) => {
      const d = Math.floor(Date.parse(date) / DAY_MS)
      const articleViews = sum(all.map((a) => dailyViews(a, d, rank.get(a.id) ?? 0)))
      const pageViews = articleViews ? Math.round(articleViews * 1.55 + 12 * unit('pv', d)) : 0
      return { date, pageViews, sessions: Math.round(pageViews / (1.8 + 0.3 * unit('ps', d))) }
    })
    return { perDay, total: sum(perDay.map((d) => d.sessions)) }
  }

  function distribute<T>(total: number, weights: [T, number][], seed: string): { key: T; value: number }[] {
    const noisy = weights.map(([key, w]) => [key, w * (0.8 + 0.4 * unit(seed, String(key)))] as const)
    const wsum = sum(noisy.map(([, w]) => w))
    return noisy
      .map(([key, w]) => ({ key, value: Math.round((total * w) / wsum) }))
      .filter((entry) => entry.value > 0)
      .sort((a, b) => b.value - a.value)
  }

  const seedOf = (query: AnalyticsQuery) => `${query.range.from}|${query.range.days}|${query.category ?? ''}`

  async function focusOf(query: AnalyticsQuery, list: ArticleStats[]): Promise<ArticleStats | null> {
    if (query.postId) {
      const hit = list.find((s) => s.article.id === query.postId)
      if (hit) return hit
      const all = await stats({ ...query, category: undefined })
      return all.find((s) => s.article.id === query.postId) ?? null
    }
    return byViews(list)[0] ?? null
  }

  const query: AnalyticsQueryProvider = {
    id: 'demo',
    label: 'Demo data',
    status: () => ({ configured: true }),

    async getOverview(q) {
      const [cur, prev] = await Promise.all([totalSessions(q), totalSessions({ ...q, range: previousRange(q.range) })])
      const [curStats, prevStats] = await Promise.all([stats(q), stats(q, previousRange(q.range))])
      const totals = (days: typeof cur, list: ArticleStats[]) => ({
        articleViews: sum(list.map((s) => s.views)),
        avgEngagedSeconds: weightedAvg(list, (s) => s.engaged),
        pageViews: sum(days.perDay.map((d) => d.pageViews)),
        sessions: days.total,
      })
      return {
        current: totals(cur, curStats),
        pageViewSeries: cur.perDay.map((d) => ({ date: d.date, value: d.pageViews })),
        previous: totals(prev, prevStats),
        sessionSeries: cur.perDay.map((d) => ({ date: d.date, value: d.sessions })),
      }
    },

    async getTopContent(q) {
      let list = await stats(q)
      const totalViews = sum(list.map((s) => s.views))
      if (q.postId) list = list.filter((s) => s.article.id === q.postId)
      return {
        items: byViews(list)
          .filter((s) => s.views > 0)
          .slice(0, q.limit)
          .map((s) => ({
            avgEngagedSeconds: Math.round(s.engaged),
            content: ref(s.article),
            sessions: s.sessions,
            share: totalViews ? s.views / totalViews : 0,
            views: s.views,
          })),
        totalViews,
      }
    },

    async getTrending(q) {
      const [cur, prev] = await Promise.all([stats(q), stats(q, previousRange(q.range))])
      const minViews = trendingFloor(q.range.days)
      const previous = new Map(prev.map((s) => [s.article.id, s.views]))
      const items = cur
        .filter((s) => s.views >= minViews)
        .map((s) => {
          const before = previous.get(s.article.id) ?? 0
          return {
            content: ref(s.article),
            growth: before ? (s.views - before) / before : null,
            previousViews: before,
            score: (s.views + 1) / (before + 1),
            views: s.views,
          }
        })
        .filter((item) => item.views > item.previousViews)
        .sort((a, b) => b.score - a.score || b.views - a.views)
        .slice(0, q.limit)
      return { items, minViews }
    },

    async getEngagement(q) {
      const list = (await stats(q)).filter((s) => s.views > 0)
      const engagedViews = Math.round(sum(list.map((s) => s.views)) * 0.83)
      const avgDepth = weightedAvg(list, (s) => s.depth)
      const avgSeconds = weightedAvg(list, (s) => s.engaged)
      const d = (avgDepth ?? 0) / 100
      const clamp = (n: number) => Math.round(Math.max(0.03, Math.min(0.98, n)) * 1000) / 1000
      const milestones: Record<ScrollMilestone, number> = list.length
        ? { 25: clamp(d + 0.28), 50: clamp(d + 0.06), 75: clamp(d - 0.16), 100: clamp(d - 0.31) }
        : { 25: 0, 50: 0, 75: 0, 100: 0 }
      const floor = trendingFloor(q.range.days)
      const result: Engagement = {
        avgEngagedSeconds: avgSeconds,
        avgScrollDepth: avgDepth,
        engagedViews,
        items: list
          .filter((s) => s.views >= floor)
          .sort((a, b) => b.engaged - a.engaged)
          .slice(0, q.limit)
          .map((s) => ({ avgEngagedSeconds: Math.round(s.engaged), avgScrollDepth: Math.round(s.depth), content: ref(s.article), views: s.views })),
        medianEngagedSeconds: avgSeconds === null ? null : Math.round(avgSeconds * 0.8),
        milestones,
        readThroughRate: list.length ? milestones[75] : null,
      }
      return result
    },

    async getJourneys(q) {
      const list = await stats({ ...q, category: undefined })
      const focus = await focusOf(q, list)
      if (!focus || focus.views === 0) return { after: [], before: [], focus: focus ? ref(focus.article) : null, focusViews: 0, transitions: [] }
      const others = list.filter((s) => s.article.id !== focus.article.id && s.views > 0)
      const steps = (direction: string, edge: 'entry' | 'exit', edgeShare: number): JourneyStep[] => {
        const edgeCount = Math.round(focus.views * edgeShare)
        const rest = Math.round((focus.views - edgeCount) * 0.7)
        const weights = others.map((s) => [s.article, s.views * affinity(focus.article, s.article) * (0.6 + unit(direction, s.article.id))] as [ContentRecord, number])
        weights.sort((a, b) => b[1] - a[1])
        const top = weights.slice(0, Math.max(0, q.limit - 1))
        const wsum = sum(top.map(([, w]) => w)) || 1
        const nodes: JourneyStep[] = [{ count: edgeCount, node: { kind: edge }, share: edgeCount / focus.views }]
        for (const [article, w] of top) {
          const count = Math.round((rest * w) / wsum)
          if (count > 0) nodes.push({ count, node: { content: ref(article), kind: 'content' }, share: count / focus.views })
        }
        return nodes.sort((a, b) => b.count - a.count)
      }
      const leaders = byViews(list).filter((s) => s.views > 0).slice(0, 8)
      const transitions = leaders
        .flatMap((a) =>
          leaders
            .filter((b) => b.article.id !== a.article.id)
            .map((b) => ({
              count: Math.round(Math.min(a.views, b.views) * 0.05 * affinity(a.article, b.article)),
              from: ref(a.article),
              to: ref(b.article),
            })),
        )
        .filter((t) => t.count > 0)
        .sort((a, b) => b.count - a.count || a.from.id.localeCompare(b.from.id))
        .slice(0, q.limit)
      return {
        after: steps('after', 'exit', 0.34 + 0.16 * unit(focus.article.id, 'exit')),
        before: steps('before', 'entry', 0.38 + 0.17 * unit(focus.article.id, 'entry')),
        focus: ref(focus.article),
        focusViews: focus.views,
        transitions,
      }
    },

    async getRelatedContent(q) {
      const list = (await stats({ ...q, category: undefined })).filter((s) => s.sessions > 0)
      const total = (await totalSessions({ ...q, category: undefined })).total || 1
      const maxAffinity = 6.6
      const pairStats = (a: ArticleStats, b: ArticleStats) => {
        const co = Math.round(Math.min(a.sessions, b.sessions) * 0.16 * (affinity(a.article, b.article) / maxAffinity))
        return {
          coSessions: co,
          jaccard: Math.round((co / Math.max(1, a.sessions + b.sessions - co)) * 1000) / 1000,
          lift: round1((co * total) / Math.max(1, a.sessions * b.sessions)),
        }
      }
      if (q.postId) {
        const focus = list.find((s) => s.article.id === q.postId) ?? null
        if (!focus) return { focus: null, items: [], pairs: [] }
        const items = list
          .filter((s) => s.article.id !== focus.article.id && (!q.category || s.article.categories.some((c) => c.slug === q.category)))
          .map((s) => ({ content: ref(s.article), ...pairStats(focus, s) }))
          .filter((item) => item.coSessions >= 2)
          .sort((a, b) => b.jaccard - a.jaccard)
          .slice(0, q.limit)
        return { focus: ref(focus.article), items, pairs: [] }
      }
      const scoped = q.category ? list.filter((s) => s.article.categories.some((c) => c.slug === q.category)) : list
      const pairs = scoped
        .flatMap((a, i) => scoped.slice(i + 1).map((b) => ({ a: ref(a.article), b: ref(b.article), ...pairStats(a, b) })))
        .filter((p) => p.coSessions >= 2)
        .sort((x, y) => y.jaccard - x.jaccard || y.coSessions - x.coSessions)
        .slice(0, q.limit)
      return { focus: null, items: [], pairs }
    },

    async getTrafficSources(q) {
      const { total } = await totalSessions(q)
      const seed = seedOf(q)
      const sources = distribute(total, SOURCES, seed).map(({ key, value }) => ({ sessions: value, share: total ? value / total : 0, source: key }))
      const external = sum(sources.filter((s) => s.source !== 'direct').map((s) => s.sessions))
      const referrers = distribute(Math.round(external * 0.85), REFERRERS.map(([host, , w]) => [host, w] as [string, number]), seed)
        .slice(0, q.limit)
        .map(({ key, value }) => ({ host: key, sessions: value, source: REFERRERS.find(([h]) => h === key)![1] }))
      return { referrers, sources, totalSessions: total }
    },

    async getPopularCategories(q) {
      const list = await stats(q)
      const byCategory = new Map<string, { engagedWeighted: number; term: TermRef; views: number }>()
      for (const s of list) {
        for (const term of s.article.categories) {
          if (q.category && term.slug !== q.category) continue
          const entry = byCategory.get(term.slug) ?? { engagedWeighted: 0, term, views: 0 }
          entry.views += s.views
          entry.engagedWeighted += s.engaged * s.views
          byCategory.set(term.slug, entry)
        }
      }
      const totalViews = sum([...byCategory.values()].map((c) => c.views))
      const items = [...byCategory.values()]
        .filter((c) => c.views > 0)
        .sort((a, b) => b.views - a.views)
        .slice(0, q.limit)
        .map((c) => ({ avgEngagedSeconds: Math.round(c.engagedWeighted / c.views), category: c.term, share: totalViews ? c.views / totalViews : 0, views: c.views }))
      return { items, totalViews }
    },

    async getUserInterests(q) {
      const list = await stats(q)
      const collect = (kind: 'category' | 'tag'): InterestItem[] => {
        const map = new Map<string, { score: number; sessions: number; term: TermRef; views: number }>()
        for (const s of list) {
          const weight = (Math.min(s.engaged, 600) / 60) * (0.5 + s.depth / 200) * 0.83
          for (const term of kind === 'category' ? s.article.categories : s.article.tags) {
            const entry = map.get(term.slug) ?? { score: 0, sessions: 0, term, views: 0 }
            entry.views += s.views
            entry.sessions += s.sessions
            entry.score += s.views * weight
            map.set(term.slug, entry)
          }
        }
        const rows = [...map.values()].filter((e) => e.views > 0).sort((a, b) => b.score - a.score).slice(0, q.limit)
        const max = rows[0]?.score || 1
        return rows.map((e) => ({ kind, relative: e.score / max, score: Math.round(e.score), sessions: e.sessions, term: e.term, views: e.views }))
      }
      return { categories: collect('category'), tags: collect('tag') }
    },

    async getAdPerformance(q) {
      const creatives = ((await options.content.listCreatives?.()) ?? []).filter((c) => c.enabled)
      const days = dayIndexes(q.range)
      const impressionSeries = days.map(() => 0)
      const clickSeries = days.map(() => 0)
      const items = creatives.map((creative) => {
        const base = 40 + 460 * unit(creative.id, 'ad-base')
        const ctr = 0.003 + 0.015 * unit(creative.id, 'ad-ctr')
        let impressions = 0
        let clicks = 0
        days.forEach((day, i) => {
          const weekday = [0.72, 1.05, 1.1, 1.08, 1.04, 0.95, 0.7][((day % 7) + 7 + 4) % 7]
          const shown = Math.round(base * weekday * (0.7 + 0.6 * unit(creative.id, 'ad-day', day)))
          const clicked = Math.round(shown * ctr * (0.7 + 0.6 * unit(creative.id, 'ad-click', day)))
          impressions += shown
          clicks += clicked
          impressionSeries[i] += shown
          clickSeries[i] += clicked
        })
        const video = creative.mediaType === 'video'
        const videoStarts = video ? Math.round(impressions * (0.55 + 0.3 * unit(creative.id, 'ad-start'))) : 0
        const videoCompletions = video ? Math.round(videoStarts * (0.3 + 0.4 * unit(creative.id, 'ad-complete'))) : 0
        return { clicks, creative, impressions, videoCompletions, videoStarts }
      })

      /** Splits an integer by weights so the parts add up exactly. */
      const split = (total: number, weights: number[]): number[] => {
        const sumWeights = sum(weights) || 1
        let left = total
        return weights.map((w, i) => {
          const part = i === weights.length - 1 ? left : Math.min(left, Math.round((total * w) / sumWeights))
          left -= part
          return part
        })
      }
      // The region a slot type normally sits in, so demo rows read like real ones (e.g. 320x50 = sticky footer).
      const regionOf = (slotType: string, salt: string): string => {
        if (slotType.startsWith('inread')) return 'inread'
        if (/970x250|728x90/.test(slotType)) return 'top'
        if (/320x50/.test(slotType)) return 'stickyFooter'
        if (/750x450/.test(slotType)) return 'interstitial'
        if (/300x(250|600)/.test(slotType)) return unit(salt, slotType, 'ad-region') < 0.7 ? 'sidebar' : 'afterContent'
        return 'block'
      }
      const placements = new Map<string, { clicks: number; impressions: number; placementKey: string; region: string; slotType: string; videoCompletions: number; videoStarts: number }>()
      for (const item of items) {
        const slots = item.creative.slotTypes.length ? item.creative.slotTypes : ['banner300x250']
        const weights = slots.map((slot) => 0.3 + unit(item.creative.id, slot, 'ad-share'))
        const parts = {
          clicks: split(item.clicks, weights),
          impressions: split(item.impressions, weights),
          videoCompletions: split(item.videoCompletions, weights),
          videoStarts: split(item.videoStarts, weights),
        }
        slots.forEach((slotType, i) => {
          const region = regionOf(slotType, item.creative.id)
          const placementKey = `demo-${region}`
          const key = `${placementKey}|${slotType}`
          const entry = placements.get(key) ?? { clicks: 0, impressions: 0, placementKey, region, slotType, videoCompletions: 0, videoStarts: 0 }
          entry.clicks += parts.clicks[i]
          entry.impressions += parts.impressions[i]
          entry.videoCompletions += parts.videoCompletions[i]
          entry.videoStarts += parts.videoStarts[i]
          placements.set(key, entry)
        })
      }
      const byImpressions = <T extends { impressions: number }>(rows: T[], tie: (row: T) => string) =>
        rows.sort((a, b) => b.impressions - a.impressions || tie(a).localeCompare(tie(b)))
      const total = items.reduce(
        (acc, i) => ({ clicks: acc.clicks + i.clicks, impressions: acc.impressions + i.impressions, videoCompletions: acc.videoCompletions + i.videoCompletions, videoStarts: acc.videoStarts + i.videoStarts }),
        { clicks: 0, impressions: 0, videoCompletions: 0, videoStarts: 0 },
      )
      const dates = rangeDays(q.range)
      return {
        clickSeries: dates.map((date, i) => ({ date, value: clickSeries[i] })),
        creatives: byImpressions(
          items.map((i) => ({ ...adStats(i), creative: { id: i.creative.id, name: i.creative.name }, mediaType: i.creative.mediaType })),
          (row) => row.creative.id,
        ).slice(0, 50),
        impressionSeries: dates.map((date, i) => ({ date, value: impressionSeries[i] })),
        placements: byImpressions(
          [...placements.values()].map(({ placementKey, region, slotType, ...counts }) => ({ ...adStats(counts), placementKey, region, slotType })),
          (row) => `${row.placementKey}|${row.slotType}`,
        ).slice(0, 50),
        totals: items.length ? adStats(total) : zeroAdStats(),
      }
    },

    async getTrafficLocations(q) {
      const { total } = await totalSessions(q)
      const seed = seedOf(q)
      const countries = distribute(total, COUNTRIES, seed)
        .slice(0, q.limit)
        .map(({ key, value }) => ({ code: key, name: countryName(key), sessions: value, share: total ? value / total : 0 }))
      const cities = distribute(Math.round(total * 0.62), CITIES.map(([city, , w]) => [city, w] as [string, number]), seed)
        .slice(0, q.limit)
        .map(({ key, value }) => ({ city: key, countryCode: CITIES.find(([c]) => c === key)![1], sessions: value }))
      return { cities, countries, totalSessions: total }
    },
  }

  return { collector: { capture: async () => undefined, enabled: true, id: 'demo' }, id: 'demo', query }
}
