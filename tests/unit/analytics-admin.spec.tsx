import '../helpers/nextMocks'

import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@payloadcms/ui', () => ({
  Gutter: ({ children }: { children: React.ReactNode }) => <div data-gutter>{children}</div>,
}))
vi.mock('@payloadcms/next/templates', () => ({
  DefaultTemplate: ({ children }: { children: React.ReactNode }) => <div data-template>{children}</div>,
}))

import { AnalyticsNavLink } from '@/admin/analytics/AnalyticsNavLink'
import { AnalyticsPanel, type PanelProps } from '@/admin/analytics/AnalyticsPanel'
import { Bar, BarList, ContentLink, Delta, Sparkline, StackedBar } from '@/admin/analytics/charts'
import { ALL_WIDGETS, loadWidgets } from '@/admin/analytics/data'
import { AnalyticsDashboardCard } from '@/admin/analytics/DashboardCard'
import { change, formatChange, formatCount, formatDuration, formatPercent, formatTime, sourceLabel } from '@/admin/analytics/format'
import { isEmpty, OverviewTiles, WidgetCard } from '@/admin/analytics/widgets'
import { analyticsPanelProps } from '@/admin/analytics/AnalyticsView'
import { createDemoProvider } from '@/analytics/providers/demo'
import { createNoopProvider } from '@/analytics/providers/noop'
import { buildQuery } from '@/analytics/range'
import { createAnalyticsService, type AnalyticsService } from '@/analytics/service'
import { AnalyticsProviderError, type AnalyticsQueryProvider, type AnalyticsResult } from '@/analytics/types'

import { directory } from '../helpers/analytics'
import { resetNextMocks, setPathname } from '../helpers/nextMocks'
import { parseHtml, renderHtml, renderServer, textOf } from '../helpers/render'
import { fakeUser } from '../helpers/users'

beforeEach(resetNextMocks)

const NOW = Date.parse('2026-12-10T12:00:00Z')
const query = buildQuery({ limit: 10, range: '30d' }, NOW)
const admin = fakeUser('administrator')

const demoService = (provider: AnalyticsQueryProvider = createDemoProvider({ content: directory(), now: () => NOW }).query) =>
  createAnalyticsService({ content: directory(), now: () => NOW, provider })

async function panel(service: AnalyticsService, extra: Partial<PanelProps> = {}, q = query) {
  const { focusOptions, results } = await analyticsPanelProps(service, admin, q)
  const html = renderHtml(
    <AnalyticsPanel
      focusOptions={focusOptions}
      provider={{ id: service.providerId, label: service.providerLabel, status: service.status }}
      query={q}
      results={results}
      {...extra}
    />,
  )
  return parseHtml(html)
}

describe('format helpers', () => {
  it('formats counts, durations, percentages and changes', () => {
    expect(formatCount(999)).toBe('999')
    expect(formatCount(1234)).toBe('1,234')
    expect(formatCount(12_345)).toBe('12.3k')
    expect(formatCount(123_456)).toBe('123k')
    expect(formatCount(1_500_000)).toBe('1.5M')
    expect(formatCount(25_000_000)).toBe('25M')
    expect(formatCount(NaN)).toBe('0')
    expect(formatDuration(null)).toBe('–')
    expect(formatDuration(42.4)).toBe('42s')
    expect(formatDuration(120)).toBe('2m')
    expect(formatDuration(134)).toBe('2m 14s')
    expect(formatDuration(3720)).toBe('1h 2m')
    expect(formatPercent(0.256)).toBe('26%')
    expect(formatPercent(null)).toBe('–')
    expect(change(12, 10)).toBeCloseTo(0.2)
    expect(change(5, 0)).toBeNull()
    expect(formatChange(null)).toBe('new')
    expect(formatChange(0.001)).toBe('0%')
    expect(formatChange(0.25)).toBe('+25%')
    expect(formatChange(-0.1)).toBe('−10%')
    expect(formatTime('2026-12-10T09:05:00Z')).toBe('09:05 UTC')
    expect(formatTime('nope')).toBe('')
    expect(sourceLabel('search')).toBe('Search')
    expect(sourceLabel('other')).toBe('other')
  })
})

describe('chart primitives', () => {
  it('render accessible bars, sparklines and stacks', () => {
    expect(renderHtml(<Bar fraction={2} />)).toContain('width:100.0%')
    expect(renderHtml(<Bar fraction={NaN} tone="muted" />)).toContain('width:0.0%')
    const list = parseHtml(renderHtml(<BarList caption="Views" rows={[{ fraction: 0.5, key: 'a', label: 'A', meta: 'm', value: '5' }]} />))
    expect(list.querySelector('ol')?.getAttribute('aria-label')).toBe('Views')
    expect(list.querySelector('.ooo-an-bars__meta')?.textContent).toBe('m')
    const spark = parseHtml(renderHtml(<Sparkline label="Views per day" values={[0, 5, 10]} />))
    expect(spark.querySelector('svg')?.getAttribute('role')).toBe('img')
    expect(spark.querySelector('svg')?.getAttribute('aria-label')).toBe('Views per day')
    expect(renderHtml(<Sparkline label="x" values={[1]} />)).toBe('')
    const stack = parseHtml(renderHtml(<StackedBar caption="Sources" parts={[{ key: 'a', label: 'A', share: 0.6 }, { key: 'b', label: 'B', share: 0 }]} />))
    expect(stack.querySelectorAll('.ooo-an-stack__part')).toHaveLength(1)
    expect(textOf(renderHtml(<Delta value={0.5} />))).toContain('+50%')
    expect(textOf(renderHtml(<Delta value={-0.5} />))).toContain('−50%')
    expect(textOf(renderHtml(<Delta value={0} />))).toBe('0%')
    expect(textOf(renderHtml(<Delta value={null} />))).toBe('New')
  })

  it('links content to the public page and the editor when known', () => {
    const linked = parseHtml(renderHtml(<ContentLink content={{ adminUrl: '/admin/collections/posts/1', id: '1', publicUrl: '/posts/a', slug: 'a', title: 'A' }} />))
    expect(linked.querySelector('a.ooo-an-content__title')?.getAttribute('href')).toBe('/posts/a')
    expect(linked.querySelector('a.ooo-an-content__edit')?.getAttribute('aria-label')).toBe('Edit “A”')
    const plain = parseHtml(renderHtml(<ContentLink content={{ id: '9', slug: 'x', title: 'Gone' }} />))
    expect(plain.querySelector('a')).toBeNull()
  })
})

describe('widget states', () => {
  const range = query.range
  const base = { generatedAt: '', provider: 'p', range }
  const card = (result: AnalyticsResult<{ n: number }> | null, render = (d: { n: number }) => <b>{d.n}</b>) =>
    parseHtml(renderHtml(<WidgetCard id="w" isEmpty={(d) => d.n === 0} render={render} result={result} title="Widget" />))

  it('renders data, empty, error, rate-limit, forbidden, not-configured and missing states', () => {
    expect(card({ ...base, data: { n: 3 }, status: 'ok' }).querySelector('b')?.textContent).toBe('3')
    expect(card({ ...base, data: { n: 0 }, status: 'ok' }).body.textContent).toContain('No data for this period yet.')
    expect(card({ ...base, data: null, status: 'ok' }).body.textContent).toContain('No data')
    expect(card({ ...base, data: null, error: { code: 'unavailable', message: 'PostHog is down.' }, status: 'error' }).body.textContent).toContain('Could not load this widget. PostHog is down.')
    const limited = card({ ...base, data: null, error: { code: 'rate_limited', message: 'Slow.', retryAfter: 90 }, status: 'error' })
    expect(limited.querySelector('.ooo-an-state--warn')?.textContent).toBe('Rate limited. Slow. Try again in 1m 30s.')
    expect(card({ ...base, data: null, status: 'forbidden' }).body.textContent).toContain('Only administrators and editors')
    expect(card({ ...base, data: null, status: 'not_configured' }).body.textContent).toContain('not configured')
    expect(card(null).body.textContent).toContain('could not be loaded')
    expect(card({ ...base, data: { n: 1 }, partial: true, status: 'ok' }).querySelector('.ooo-an-card__partial')).not.toBeNull()
    const doc = card({ ...base, data: { n: 1 }, status: 'ok' })
    expect(doc.querySelector('section')?.getAttribute('aria-labelledby')).toBe('an-w-title')
    expect(doc.getElementById('an-w-title')?.textContent).toBe('Widget')
  })

  it('isolates a widget that throws while rendering', () => {
    const doc = card({ ...base, data: { n: 1 }, status: 'ok' }, () => {
      throw new Error('bad data')
    })
    expect(doc.body.textContent).toContain('could not be displayed')
  })

  it('renders overview tiles only for ok results', () => {
    expect(renderHtml(<OverviewTiles result={null} />)).toBe('')
    expect(renderHtml(<OverviewTiles result={{ ...base, data: null, status: 'error' }} />)).toBe('')
  })

  it('has empty checks for every list widget', () => {
    expect(isEmpty.topContent({ items: [], totalViews: 0 })).toBe(true)
    expect(isEmpty.engagement({ avgEngagedSeconds: null, avgScrollDepth: null, engagedViews: 0, items: [], medianEngagedSeconds: null, milestones: { 25: 0, 50: 0, 75: 0, 100: 0 }, readThroughRate: null })).toBe(true)
    expect(isEmpty.journeys({ after: [], before: [], focus: null, focusViews: 0, transitions: [] })).toBe(true)
    expect(isEmpty.related({ focus: null, items: [], pairs: [] })).toBe(true)
    expect(isEmpty.interests({ categories: [], tags: [] })).toBe(true)
    expect(isEmpty.locations({ cities: [], countries: [], totalSessions: 0 })).toBe(true)
    expect(isEmpty.trafficSources({ referrers: [], sources: [], totalSessions: 0 })).toBe(true)
    expect(isEmpty.trending({ items: [], minViews: 5 })).toBe(true)
    expect(isEmpty.categories({ items: [], totalViews: 0 })).toBe(true)
  })
})

describe('analytics panel', () => {
  it('renders all nine widgets, the Ads panel and the overview with demo data', async () => {
    const doc = await panel(demoService(), { refreshAction: async () => undefined })
    const widgets = [...doc.querySelectorAll('[data-widget]')].map((el) => el.getAttribute('data-widget'))
    expect(widgets).toEqual(['overview', 'top-content', 'trending', 'engagement', 'categories', 'interests', 'journeys', 'related', 'traffic-sources', 'locations', 'ads'])
    expect([...doc.querySelectorAll('section[data-widget]')].every((el) => el.getAttribute('data-status') === 'ok')).toBe(true)
    expect(doc.querySelector('.ooo-an-badge')?.textContent).toBe('Demo data')
    expect(doc.querySelector('.ooo-an-notice')?.textContent).toContain('sample data')
    expect(doc.querySelector('.ooo-an-range__item--active')?.getAttribute('aria-current')).toBe('page')
    expect([...doc.querySelectorAll('.ooo-an-range a')].map((a) => a.getAttribute('href'))).toEqual(['/admin/analytics?range=7d', '/admin/analytics?range=30d', '/admin/analytics?range=90d'])
    expect(doc.querySelector('.ooo-an-refresh')).not.toBeNull()
    expect(doc.querySelector('#an-focus option[value="1"]')).not.toBeNull()
    // Rows link to the public post and its edit screen.
    expect(doc.querySelector('[data-widget="top-content"] a[href^="/posts/"]')).not.toBeNull()
    expect(doc.querySelector('[data-widget="top-content"] a[href^="/admin/collections/posts/"]')).not.toBeNull()
    expect(doc.querySelector('[data-widget="locations"] abbr')?.getAttribute('title')).toBeTruthy()
    expect(doc.querySelector('[data-widget="journeys"] .ooo-an-journey__focus')).not.toBeNull()
    expect(doc.querySelector('[data-widget="related"] .ooo-an-pair')).not.toBeNull()
    expect(doc.querySelector('[data-testid="analytics-not-configured"]')).toBeNull()
    expect(doc.body.textContent).toContain('Updated')
  })

  it('keeps the focus article across range links and shows focused related reads', async () => {
    const q = buildQuery({ postId: '1', range: '7d' }, NOW)
    const doc = await panel(demoService(), {}, q)
    expect(doc.querySelector('.ooo-an-range a')?.getAttribute('href')).toBe('/admin/analytics?post=1&range=7d')
    expect(doc.querySelector('[data-widget="related"]')?.textContent).toContain('also read')
    expect((doc.querySelector('#an-focus') as HTMLSelectElement | null)?.querySelector('option[selected]')?.getAttribute('value')).toBe('1')
  })

  it('shows setup steps when not configured, without refresh or demo notice', async () => {
    const doc = await panel(createAnalyticsService({ provider: createNoopProvider().query }), { refreshAction: async () => undefined })
    const setup = doc.querySelector('[data-testid="analytics-not-configured"]')
    expect(setup?.textContent).toContain('ANALYTICS_PROVIDER=demo')
    expect(setup?.querySelectorAll('li').length).toBe(3)
    expect(doc.querySelector('.ooo-an-refresh')).toBeNull()
    expect([...doc.querySelectorAll('section[data-widget]')].every((el) => el.getAttribute('data-status') === 'not_configured')).toBe(true)
    expect(doc.querySelector('#an-focus')).toBeNull()
    const custom = createAnalyticsService({ provider: { ...createNoopProvider().query, status: () => ({ configured: false }) } })
    expect((await panel(custom)).querySelector('[data-testid="analytics-not-configured"] p')?.textContent).toBe('No analytics provider is set up.')
  })

  it('isolates failing widgets and labels a live provider', async () => {
    const demo = createDemoProvider({ content: directory(), now: () => NOW }).query
    const provider: AnalyticsQueryProvider = {
      ...demo,
      getTrending: async () => Promise.reject(new AnalyticsProviderError('rate_limited', 'Query budget exhausted.', 120)),
      id: 'posthog',
      label: 'PostHog',
    }
    const doc = await panel(demoService(provider))
    expect(doc.querySelector('[data-widget="trending"]')?.getAttribute('data-status')).toBe('error')
    expect(doc.querySelector('[data-widget="trending"]')?.textContent).toContain('Try again in 2m')
    expect(doc.querySelector('[data-widget="top-content"]')?.getAttribute('data-status')).toBe('ok')
    expect(doc.querySelector('.ooo-an-badge--live')?.textContent).toBe('PostHog')
    expect(doc.querySelector('.ooo-an-notice')).toBeNull()
  })

  it('survives a service that throws and a custom range', async () => {
    const broken = { ...demoService(), providerId: 'x', run: async () => Promise.reject(new Error('boom')) } as AnalyticsService
    const results = await loadWidgets(broken, admin, query)
    expect(Object.keys(results)).toEqual(ALL_WIDGETS)
    expect(results.topContent).toMatchObject({ error: { code: 'unknown' }, status: 'error' })
    const custom = buildQuery({ from: '2026-12-01', range: 'custom', to: '2026-12-05' }, NOW)
    const doc = await panel(demoService(), {}, custom)
    expect(doc.querySelector('.ooo-an__meta')?.textContent).toContain('Dec 1, 2026')
    expect(doc.querySelector('.ooo-an-range__item--active')).toBeNull()
    expect(doc.querySelector('#an-focus input, form.ooo-an-focus input[name="range"]')?.getAttribute('value')).toBe('')
  })
})

describe('sidebar link and dashboard card', () => {
  it('shows the nav link to administrators and editors only, marking the active page', () => {
    expect(renderHtml(<AnalyticsNavLink user={fakeUser('author')} />)).toBe('')
    expect(renderHtml(<AnalyticsNavLink user={null} />)).toBe('')
    setPathname('/admin')
    const idle = parseHtml(renderHtml(<AnalyticsNavLink user={fakeUser('editor')} />))
    expect(idle.querySelector('a#nav-analytics')?.getAttribute('href')).toBe('/admin/analytics')
    expect(idle.querySelector('.nav__link-indicator')).toBeNull()
    setPathname('/admin/analytics')
    const active = parseHtml(renderHtml(<AnalyticsNavLink user={admin} />))
    expect(active.querySelector('a')?.getAttribute('aria-current')).toBe('page')
    expect(active.querySelector('.nav__link-indicator')).not.toBeNull()
  })

  it('renders the dashboard card for admins/editors with totals and top articles', async () => {
    const doc = parseHtml(await renderServer(AnalyticsDashboardCard, { service: demoService(), user: admin }))
    expect(doc.querySelector('[data-testid="analytics-summary"]')).not.toBeNull()
    expect(doc.querySelectorAll('.ooo-dash__list li').length).toBeGreaterThan(0)
    expect(doc.querySelector('.ooo-an-badge--demo')).not.toBeNull()
    expect(doc.body.textContent).toContain('page views')
    expect(await renderServer(AnalyticsDashboardCard, { service: demoService(), user: fakeUser('contributor') })).toBe('')
  })

  it('handles not-configured, empty and failing services on the dashboard', async () => {
    const none = parseHtml(await renderServer(AnalyticsDashboardCard, { service: createAnalyticsService({ provider: createNoopProvider().query }), user: admin }))
    expect(none.body.textContent).toContain('Not configured.')
    const emptyService = createAnalyticsService({ content: directory([]), provider: createDemoProvider({ content: directory([]) }).query })
    expect(parseHtml(await renderServer(AnalyticsDashboardCard, { service: emptyService, user: admin })).body.textContent).toContain('No views yet.')
    const failing = createAnalyticsService({
      provider: { ...createDemoProvider({ content: directory() }).query, getOverview: async () => Promise.reject(new Error('x')), getTopContent: async () => Promise.reject(new Error('x')), id: 'posthog' },
    })
    expect(parseHtml(await renderServer(AnalyticsDashboardCard, { service: failing, user: admin })).body.textContent).toContain('could not be loaded')
  })
})
