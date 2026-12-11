import { beforeEach, describe, expect, it } from 'vitest'

import {
  clearOverrides,
  getOverride,
  mergeSettings,
  OVERRIDE_TTL_MS,
  sanitizeOverride,
  setOverride,
} from '@/utilities/siteSettingsPreview'

describe('sanitizeOverride', () => {
  it('keeps whitelisted keys with valid types and drops the rest', () => {
    const out = sanitizeOverride({
      commentBlocklistKeywords: 'secret',
      dateFormat: 'iso',
      footerText: 'Hi',
      id: 5,
      showTaglineInHeader: true,
      siteTitle: 'My site',
      tagline: null,
    })
    expect(out).toEqual({ dateFormat: 'iso', footerText: 'Hi', showTaglineInHeader: true, siteTitle: 'My site', tagline: '' })
  })

  it('rejects wrong types, unknown select values and clamps numbers', () => {
    const out = sanitizeOverride({ dateFormat: 'weird', postsPerPage: '500', showAdminLink: 'yes', siteTitle: 4 })
    expect(out).toEqual({ postsPerPage: 100 })
  })

  it('accepts relation ids or objects and null to clear', () => {
    expect(sanitizeOverride({ homepage: { id: '64f0000000000000000000a7' }, logo: '64f0000000000000000000b8', siteIcon: null, postsPage: 'x' })).toEqual({
      homepage: '64f0000000000000000000a7',
      logo: '64f0000000000000000000b8',
      siteIcon: null,
    })
  })

  it('caps text length and tolerates non-objects', () => {
    expect((sanitizeOverride({ siteTitle: 'a'.repeat(1000) }).siteTitle as string).length).toBe(200)
    expect(sanitizeOverride('x')).toEqual({})
    expect(sanitizeOverride([1])).toEqual({})
  })
})

describe('mergeSettings and store', () => {
  beforeEach(() => clearOverrides())

  it('lets override win and substitutes resolved relations', () => {
    const merged = mergeSettings({ logo: { id: 1 }, siteTitle: 'Old', tagline: 'T' }, { logo: 2, siteTitle: 'New' }, { logo: { id: 2, url: '/x' } })
    expect(merged).toEqual({ logo: { id: 2, url: '/x' }, siteTitle: 'New', tagline: 'T' })
  })

  it('is per user and expires', () => {
    setOverride(1, { siteTitle: 'A' }, 1000)
    expect(getOverride(1, 1000 + 10)).toEqual({ siteTitle: 'A' })
    expect(getOverride(2, 1000 + 10)).toBeNull()
    expect(getOverride(1, 1000 + OVERRIDE_TTL_MS + 1)).toBeNull()
  })

  it('clears on save', () => {
    setOverride(1, { siteTitle: 'A' })
    clearOverrides()
    expect(getOverride(1)).toBeNull()
  })
})
