import { describe, expect, it, beforeEach, afterEach } from 'vitest'

import { slugify } from '@/utilities/slugify'
import { menuDocHref } from '@/menus'
import { backgroundLuminance } from '@/utilities/color'
import { generatePreviewPath } from '@/utilities/generatePreviewPath'

describe('slugify', () => {
  it('lowercases and hyphenates', () => {
    expect(slugify('The Monday That Never Started')).toBe('the-monday-that-never-started')
  })
  it('strips diacritics', () => {
    expect(slugify('Café Münster à Porto')).toBe('cafe-munster-a-porto')
  })
  it('trims separators and collapses symbols', () => {
    expect(slugify('  --Hello,   World!!  ')).toBe('hello-world')
  })
  it('returns empty for no usable characters', () => {
    expect(slugify('   !!! ')).toBe('')
    expect(slugify('')).toBe('')
  })
})

describe('generatePreviewPath', () => {
  const original = process.env.PREVIEW_SECRET
  beforeEach(() => {
    process.env.PREVIEW_SECRET = 's3cret'
  })
  afterEach(() => {
    if (original === undefined) delete process.env.PREVIEW_SECRET
    else process.env.PREVIEW_SECRET = original
  })

  const pathOf = (url: string) => new URL(url, 'http://x').searchParams.get('path')

  it('uses /posts/untitled for an empty slug', () => {
    expect(pathOf(generatePreviewPath('', undefined))).toBe('/posts/untitled')
    expect(pathOf(generatePreviewPath(null))).toBe('/posts/untitled')
    expect(pathOf(generatePreviewPath('   '))).toBe('/posts/untitled')
  })
  it('uses the slug when present', () => {
    expect(pathOf(generatePreviewPath('my-post'))).toBe('/posts/my-post')
  })
  it('appends the id as ?id=', () => {
    expect(pathOf(generatePreviewPath('', 6))).toBe('/posts/untitled?id=6')
    expect(pathOf(generatePreviewPath('my-post', 'abc'))).toBe('/posts/my-post?id=abc')
  })
  it('points at the preview route and never carries the secret', () => {
    const url = generatePreviewPath('x')
    expect(url.startsWith('/next/preview?')).toBe(true)
    expect(new URL(url, 'http://x').searchParams.has('previewSecret')).toBe(false)
    expect(url).not.toContain('s3cret')
  })
})

describe('menuDocHref', () => {
  it('maps posts and categories', () => {
    expect(menuDocHref({ slug: 'a' }, 'posts')).toBe('/posts/a')
    expect(menuDocHref({ slug: 'field-notes' }, 'categories')).toBe('/category/field-notes')
  })
  it('returns null without a slug or for unknown collections', () => {
    expect(menuDocHref({}, 'posts')).toBeNull()
    expect(menuDocHref({ slug: '' }, 'posts')).toBeNull()
    expect(menuDocHref({ slug: 'a' }, 'media')).toBeNull()
  })
})

describe('backgroundLuminance', () => {
  it('handles null and unparseable input', () => {
    expect(backgroundLuminance(null)).toBeNull()
    expect(backgroundLuminance(undefined)).toBeNull()
    expect(backgroundLuminance('rebeccapurple')).toBeNull()
  })
  it('computes hex luminance', () => {
    expect(backgroundLuminance('#ffffff')).toBeCloseTo(1, 5)
    expect(backgroundLuminance('#000000')).toBe(0)
    expect(backgroundLuminance('#0a0a0a')!).toBeLessThan(0.4)
  })
  it('reads hsl lightness as a fraction', () => {
    expect(backgroundLuminance('hsl(220 10% 20%)')).toBeCloseTo(0.2, 5)
  })
})
