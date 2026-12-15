/** Shared analytics test fixtures: CMS articles and PostHog Query API responses (no network). */
import { vi } from 'vitest'

import type { ContentDirectory, ContentRecord, CreativeRecord } from '@/analytics/content'
import type { PosthogConfig } from '@/analytics/providers/posthog/config'

export const ARTICLES: ContentRecord[] = [
  { categories: [{ name: 'Travel', slug: 'travel' }], id: '1', publishedAt: '2026-01-01T00:00:00Z', slug: 'one', tags: [{ name: 'Kyoto', slug: 'kyoto' }], title: 'One' },
  { categories: [{ name: 'Travel', slug: 'travel' }, { name: 'Food', slug: 'food' }], id: '2', publishedAt: '2026-12-08T00:00:00Z', slug: 'two', tags: [], title: 'Two' },
  { categories: [{ name: 'Food', slug: 'food' }], id: '3', publishedAt: null, slug: 'three', tags: [{ name: 'Kyoto', slug: 'kyoto' }], title: 'Three' },
  { categories: [], id: '4', publishedAt: '2025-06-01T00:00:00Z', slug: 'four', tags: [{ name: 'Desk', slug: 'desk' }], title: 'Four' },
]
export const CREATIVES: CreativeRecord[] = [
  { enabled: true, id: 'c1', mediaType: 'image', name: 'Spring banner', slotTypes: ['banner300x250', 'banner970x250'] },
  { enabled: true, id: 'c2', mediaType: 'video', name: 'Product film', slotTypes: ['banner300x250'] },
  { enabled: false, id: 'c3', mediaType: 'image', name: 'Paused', slotTypes: [] },
]
export const directory = (articles = ARTICLES, creatives: CreativeRecord[] = []): ContentDirectory => ({
  listArticles: async () => articles,
  listCreatives: async () => creatives,
})

// ---------- PostHog Query API fixtures (positional rows, as the API returns them) ----------

export const POSTHOG_FIXTURES: Record<string, unknown[][]> = {
  'site-analytics: ad creatives': [
    ['c1', 'image', 1000, 25, 0, 0],
    ['gone', 'video', 400, 4, 300, 90],
  ],
  // More than the two creative rows add up to: the list is limited, the totals are not.
  'site-analytics: ad totals': [[1500, 30, 320, 95]],
  'site-analytics: ad placements': [
    ['p1', 'banner300x250', 'top', 900, 20, 100, 30],
    ['block:b9', 'banner970x250', 'block', 500, 9, 200, 60],
  ],
  'site-analytics: ad series': [['2026-12-09', 70, 3]],
  'site-analytics: article labels': [
    ['1', 'one', 'One'],
    ['2', 'two', 'Two'],
    ['3', 'three', 'Three'],
  ],
  'site-analytics: article transitions': [
    ['1', '2', 9],
    ['2', '3', 4],
  ],
  'site-analytics: co-reading pairs': [
    ['1', '2', 6],
    ['1', '3', 2],
  ],
  'site-analytics: engagement by article': [['1', 'one', 'One', 40, 182.4, 71.2]],
  'site-analytics: engagement summary': [[100, 80, 150.55, 120, 66.66, 0.9, 0.7, 0.5, 0.3]],
  'site-analytics: interests by category': [
    ['travel', 120.6, 30, 50],
    ['food', 60.3, 12, 20],
  ],
  'site-analytics: interests by tag': [['kyoto', 33, 9, 12]],
  'site-analytics: journeys for article': [
    ['', '2', 10],
    ['3', '', 5],
    ['1', '1', 1],
  ],
  'site-analytics: locations': [
    ['GB', 'United Kingdom', 'London', 30],
    ['GB', 'United Kingdom', 'Leeds', 10],
    ['US', 'United States', '', 20],
    ['', '', '', 5],
  ],
  'site-analytics: overview series': [['2026-12-09', 40, 20]],
  'site-analytics: overview totals': [[400, 200, 150, 30000, 300, 100, 120, 10000]],
  'site-analytics: popular categories': [
    ['travel', 70, 140.2],
    ['food', 30, null],
  ],
  'site-analytics: sessions per article': [
    ['1', 'one', 'One', 20, 50],
    ['2', 'two', 'Two', 10, 50],
    ['3', 'three', 'Three', 4, 50],
  ],
  'site-analytics: top content': [
    ['1', 'one', 'One', 60, 50, 120.4],
    ['2', 'two', 'Two', 40, 30, null],
  ],
  'site-analytics: total article views': [[200]],
  'site-analytics: traffic sources': [
    ['search', 'google.com', 30],
    ['direct', '', 50],
    ['social', 't.co', 10],
    ['social', 'linkedin.com', 5],
    ['weird', '', 5],
  ],
  'site-analytics: trending': [
    ['2', 'two', 'Two', 30, 0],
    ['1', 'one', 'One', 60, 20],
  ],
}

export const POSTHOG_CONFIG: PosthogConfig = {
  apiHost: 'https://eu.posthog.com',
  host: 'https://eu.i.posthog.com',
  personalKey: 'phx_test',
  projectId: '123',
  projectKey: 'phc_test',
}

export function posthogFetch(overrides: Record<string, (() => Response) | unknown[][]> = {}) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/batch/')) return new Response('{}', { status: 200 })
    const body = JSON.parse(String(init?.body)) as { name: string; query: { kind: string; query: string } }
    const override = overrides[body.name]
    if (typeof override === 'function') return override()
    const results = override ?? POSTHOG_FIXTURES[body.name]
    if (!results) return new Response('unknown query', { status: 400 })
    return Response.json({ columns: [], results })
  })
}

