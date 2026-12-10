import { describe, expect, it } from 'vitest'

import { Icon } from '@/admin/brand/Icon'
import { Logo } from '@/admin/brand/Logo'
import { ITP_PATHS } from '@/admin/brand/paths'

import { parseHtml, renderHtml } from '../helpers/render'

describe('admin brand marks', () => {
  it('ships non-empty SVG path data', () => {
    expect(ITP_PATHS.length).toBeGreaterThan(5)
    expect(ITP_PATHS.every((d) => /^M[\d.-]/.test(d))).toBe(true)
  })

  it('Logo is the full lockup, painted with currentColor and labelled for assistive tech', () => {
    const svg = parseHtml(renderHtml(<Logo />)).querySelector('svg')!
    expect(svg.getAttribute('aria-label')).toBe('ITP Media Group')
    expect(svg.getAttribute('role')).toBe('img')
    expect(svg.getAttribute('fill')).toBe('currentColor')
    expect(svg.getAttribute('viewBox')).toBe('0 0 760 254')
    expect(svg.querySelectorAll('path')).toHaveLength(ITP_PATHS.length)
  })

  it('Icon is the cropped mark of the same lockup', () => {
    const svg = parseHtml(renderHtml(<Icon />)).querySelector('svg')!
    expect(svg.getAttribute('aria-label')).toBe('ITP')
    expect(svg.getAttribute('viewBox')).toBe('-4 -4 360 262')
    expect([...svg.querySelectorAll('path')].map((p) => p.getAttribute('d'))).toEqual(ITP_PATHS)
  })
})
