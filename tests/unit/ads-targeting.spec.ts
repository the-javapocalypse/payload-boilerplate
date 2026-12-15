import { describe, expect, it } from 'vitest'

import { buildTargeting, cleanTargetingValue, HOME_TARGETING, sectFor } from '@/ads/targeting'

describe('cleanTargetingValue', () => {
  it('lower-cases and strips quotes, commas, semicolons, angle brackets and apostrophes', () => {
    expect(cleanTargetingValue(`Culture, "Music"; <b>Pop's</b>`)).toBe('culture music bpops/b')
  })

  it('caps at 41 characters', () => {
    const value = cleanTargetingValue('a'.repeat(60))
    expect(value).toHaveLength(41)
    expect(cleanTargetingValue('x'.repeat(41))).toHaveLength(41)
  })

  it('does not leave a trailing space after the cap', () => {
    expect(cleanTargetingValue(`${'a'.repeat(40)} bbb`)).toBe('a'.repeat(40))
  })
})

describe('sectFor', () => {
  it('puts parents before their category and skips duplicates', () => {
    expect(
      sectFor([
        { id: '1', parentSlugs: ['culture'], slug: 'music' },
        { id: '2', parentSlugs: ['culture'], slug: 'film' },
      ]),
    ).toBe('culture music film')
  })

  it('caps the whole string at 41 characters', () => {
    const long = Array.from({ length: 10 }, (_, i) => ({ id: String(i), slug: `category-number-${i}` }))
    expect(sectFor(long).length).toBeLessThanOrEqual(41)
  })
})

describe('buildTargeting', () => {
  it('uses the fixed homepage values', () => {
    expect(buildTargeting({ pageType: 'home', path: '/' })).toEqual({
      artid: '00000',
      cat: 'home-home',
      parent: '',
      sect: 'home',
      sub: '',
      url: '/',
    })
    expect(HOME_TARGETING.sect).toBe('home')
  })

  it('post: sect from categories and parents, cat is the first category, artid the doc id, url the path', () => {
    const targeting = buildTargeting({
      categories: [
        { id: 'c2', parentSlugs: ['culture'], slug: 'Music' },
        { id: 'c3', slug: 'news' },
      ],
      docId: '88247',
      pageType: 'post',
      path: '/posts/michael-buble?replyTo=1#respond',
    })
    expect(targeting).toEqual({
      artid: '88247',
      cat: 'music',
      parent: '',
      sect: 'culture music news',
      sub: '',
      url: '/posts/michael-buble',
    })
  })

  it('post without categories falls back to the page type', () => {
    const targeting = buildTargeting({ docId: '1', pageType: 'post', path: '/posts/a' })
    expect(targeting.sect).toBe('post')
    expect(targeting.cat).toBe('post')
  })

  it('category archive: sect is the category plus parents, artid the category id', () => {
    const targeting = buildTargeting({
      categories: [{ id: 'cat9', parentSlugs: ['culture'], slug: 'music' }],
      pageType: 'category',
      path: '/category/music',
    })
    expect(targeting).toMatchObject({ artid: 'cat9', cat: 'music', sect: 'culture music', url: '/category/music' })
  })

  it.each(['tag', 'author', 'date', 'search', 'posts-index'] as const)('%s: sect is the page type, artid 00000', (pageType) => {
    expect(buildTargeting({ pageType, path: '/x' })).toMatchObject({ artid: '00000', cat: pageType, sect: pageType })
  })

  it('page: sect is page and artid the page id', () => {
    expect(buildTargeting({ docId: 'p1', pageType: 'page', path: '/about' })).toMatchObject({ artid: 'p1', sect: 'page' })
  })
})
