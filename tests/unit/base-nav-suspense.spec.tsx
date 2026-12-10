import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useSearchParams: () => {
    throw new Promise(() => {}) // never resolves: the Suspense fallback is what renders
  },
}))

import { SiteNav } from '@/themes/base/SiteNav'

import { link } from '../helpers/base'
import { parseHtml, renderHtml } from '../helpers/render'

describe('SiteNav while search params suspend (static prerender)', () => {
  it('falls back to a plain anchor, keeping class, href and new-tab attributes', () => {
    const doc = parseHtml(
      renderHtml(
        <SiteNav
          items={[link('a', 'Plain', '/plain', { appearance: 'button' }), link('b', 'Ext', 'https://x.test', { newTab: true })]}
          label="Site"
          topLevelIcons="hide"
          variant="header"
        />,
      ),
    )
    const plain = doc.querySelector('a[href="/plain"]')!
    expect(plain.className).toBe('nav-button')
    expect(plain.hasAttribute('aria-current')).toBe(false)
    const ext = doc.querySelector('a[href="https://x.test"]')!
    expect(ext.getAttribute('target')).toBe('_blank')
    expect(ext.getAttribute('rel')).toBe('noreferrer')
  })
})
