import '../helpers/nextMocks'

import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@payloadcms/ui', () => ({ Gutter: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }))
vi.mock('@payloadcms/next/templates', () => ({ DefaultTemplate: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }))

import { AnalyticsPanel } from '@/admin/analytics/AnalyticsPanel'
import { ALL_WIDGETS } from '@/admin/analytics/data'
import { AnalyticsDashboardCard } from '@/admin/analytics/DashboardCard'
import { analyticsPanelProps } from '@/admin/analytics/AnalyticsView'
import { isEmpty, renderAdPerformance } from '@/admin/analytics/widgets'
import { emptyData } from '@/analytics/empty'
import { createDemoProvider } from '@/analytics/providers/demo'
import { createNoopProvider } from '@/analytics/providers/noop'
import { buildQuery } from '@/analytics/range'
import { createAnalyticsService, type AnalyticsService } from '@/analytics/service'
import type { AdPerformance } from '@/analytics/types'

import { CREATIVES, directory } from '../helpers/analytics'
import { resetNextMocks } from '../helpers/nextMocks'
import { parseHtml, renderHtml, renderServer } from '../helpers/render'
import { fakeUser } from '../helpers/users'

beforeEach(resetNextMocks)

const NOW = Date.parse('2026-12-10T12:00:00Z')
const query = buildQuery({ limit: 10, range: '30d' }, NOW)
const admin = fakeUser('administrator')

const service = (creatives = CREATIVES) =>
  createAnalyticsService({ content: directory(undefined, creatives), now: () => NOW, provider: createDemoProvider({ content: directory(undefined, creatives), now: () => NOW }).query })

async function panel(svc: AnalyticsService, q = query) {
  const { focusOptions, results } = await analyticsPanelProps(svc, admin, q)
  return parseHtml(
    renderHtml(<AnalyticsPanel focusOptions={focusOptions} provider={{ id: svc.providerId, label: svc.providerLabel, status: svc.status }} query={q} results={results} />),
  )
}

describe('Ads panel', () => {
  it('is loaded with the other widgets', () => {
    expect(ALL_WIDGETS).toContain('adPerformance')
  })

  it('lists creatives by impressions with names, rates and placements', async () => {
    const doc = await panel(service())
    const card = doc.querySelector('[data-widget="ads"]')!
    expect(card.getAttribute('data-status')).toBe('ok')
    expect(card.querySelector('h2')?.textContent).toBe('Ads')
    const rows = [...card.querySelectorAll('table')[0].querySelectorAll('tbody tr')]
    expect(rows).toHaveLength(2)
    const names = rows.map((r) => r.querySelector('.ooo-an-content__title')?.textContent)
    expect(names.sort()).toEqual(['Product film', 'Spring banner'])
    expect(rows[0].querySelector('a')?.getAttribute('href')).toMatch(/^\/admin\/collections\/ad-creatives\/c[12]$/)
    const impressions = rows.map((r) => Number((r.querySelectorAll('td')[1].textContent ?? '').replace(/[^\d]/g, '')))
    expect(card.textContent).toContain('Impressions')
    expect(card.textContent).toContain('CTR')
    expect(card.textContent).toContain('Completion rate')
    expect(impressions.every((n) => n > 0)).toBe(true)
    expect(card.querySelectorAll('table')).toHaveLength(2)
    expect(card.querySelectorAll('svg[aria-label="Ad impressions per day"]')).toHaveLength(1)
    expect(card.textContent).not.toContain('No custom ads yet')
  })

  it('shows the empty state when there are no custom ads', async () => {
    const doc = await panel(service([]))
    const card = doc.querySelector('[data-widget="ads"]')!
    expect(card.textContent).toContain('No custom ads yet')
    expect(card.querySelector('table')).toBeNull()
    const none = await panel(createAnalyticsService({ provider: createNoopProvider().query }))
    expect(none.querySelector('[data-widget="ads"]')?.getAttribute('data-status')).toBe('not_configured')
  })

  it('shows a non-admin nothing: the service refuses', async () => {
    const result = await service().run('adPerformance', query, fakeUser('author'))
    expect(result.status).toBe('forbidden')
  })

  it('renders deleted creatives and isEmpty', () => {
    const data: AdPerformance = {
      ...emptyData('adPerformance', query),
      creatives: [{ clicks: 1, completionRate: null, creative: { deleted: true, id: 'x', name: 'x' }, ctr: 0.1, impressions: 10, mediaType: 'video', videoCompletions: 0, videoStarts: 0 }],
      totals: { clicks: 1, completionRate: null, ctr: 0.1, impressions: 10, videoCompletions: 0, videoStarts: 0 },
    }
    const html = renderHtml(<>{renderAdPerformance(data)}</>)
    expect(html).toContain('Video · deleted')
    expect(html).toContain('10.00%')
    expect(isEmpty.adPerformance(data)).toBe(false)
    expect(isEmpty.adPerformance(emptyData('adPerformance', query))).toBe(true)
  })
})

describe('dashboard card: ads', () => {
  it('shows a compact ad summary when there are impressions, and nothing otherwise', async () => {
    const withAds = parseHtml(await renderServer(AnalyticsDashboardCard, { service: service(), user: admin }))
    const summary = withAds.querySelector('[data-testid="analytics-ads-summary"]')
    expect(summary?.textContent).toContain('impressions')
    expect(summary?.textContent).toContain('CTR')
    const without = parseHtml(await renderServer(AnalyticsDashboardCard, { service: service([]), user: admin }))
    expect(without.querySelector('[data-testid="analytics-ads-summary"]')).toBeNull()
  })
})
