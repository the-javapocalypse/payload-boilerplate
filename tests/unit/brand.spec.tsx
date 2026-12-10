import { describe, expect, it } from 'vitest'

import { Icon } from '../../src/admin/brand/Icon'
import { Logo } from '../../src/admin/brand/Logo'
import { ITP_PATHS } from '../../src/admin/brand/paths'
import { parseHtml, renderServer } from '../helpers/render'

describe('admin brand graphics', () => {
  it('ships the lockup path data', () => {
    expect(ITP_PATHS.length).toBeGreaterThan(5)
    expect(ITP_PATHS.every((d) => d.startsWith('M') || d.startsWith('m'))).toBe(true)
  })

  it('renders the full logo with currentColor so it follows the admin theme', async () => {
    const doc = parseHtml(await renderServer(Logo, {}))
    const svg = doc.querySelector('svg')
    expect(svg?.getAttribute('aria-label')).toBe('ITP Media Group')
    expect(svg?.getAttribute('fill')).toBe('currentColor')
    expect(svg?.getAttribute('viewBox')).toBe('0 0 760 254')
    expect(doc.querySelectorAll('path')).toHaveLength(ITP_PATHS.length)
  })

  it('renders the boxed mark cropped to the left of the lockup', async () => {
    const doc = parseHtml(await renderServer(Icon, {}))
    const svg = doc.querySelector('svg')
    expect(svg?.getAttribute('aria-label')).toBe('ITP')
    expect(svg?.getAttribute('fill')).toBe('currentColor')
    expect(svg?.getAttribute('viewBox')).toBe('-4 -4 360 262')
  })
})
