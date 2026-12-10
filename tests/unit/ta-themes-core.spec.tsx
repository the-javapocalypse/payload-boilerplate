import '../helpers/nextMocks'

import { existsSync } from 'node:fs'
import path from 'node:path'

import React from 'react'
import { describe, expect, it } from 'vitest'

import { defineTheme, defineThemeManifest } from '@/themes/contract'
import { pageTemplateOptions, themeOptions } from '@/themes/manifests'
import { manifests } from '@/themes/registry.manifests.generated'
import { themeSlugs, themes } from '@/themes/registry.generated'
import { renderPageTemplate, resolvePageTemplate, resolveTheme, themeChain } from '@/themes/resolveTheme'
import { isInstalledTheme, DEFAULT_THEME_SLUG, THEME_PREVIEW_COOKIE } from '@/themes/resolve'
import { collectFieldDefaults, deepMerge, flattenLeaves, mergeAppearanceDefaults } from '@/themes/appearanceMerge'

import { renderHtml } from '../helpers/render'

const publicDir = path.resolve(__dirname, '../../public')

describe('installed theme manifests', () => {
  it('registry slugs match manifest slugs and registry keys', () => {
    expect(themeSlugs.sort()).toEqual(['base', 'magazine', 'ooo', 'twentyfive'])
    for (const [key, manifest] of Object.entries(manifests)) {
      expect(manifest.slug).toBe(key)
      expect(themes[key].slug).toBe(key)
    }
  })

  it.each(Object.values(manifests))('$slug has a complete, consistent manifest', (manifest) => {
    expect(manifest.name).toBeTruthy()
    expect(manifest.description.length).toBeGreaterThan(10)
    expect(manifest.version).toMatch(/^\d+\.\d+\.\d+$/)
    expect(manifest.screenshot).toBe(`/themes/${manifest.slug}/screenshot.png`)
    expect(existsSync(path.join(publicDir, manifest.screenshot))).toBe(true)
    if (manifest.slug !== 'base') {
      // Everything but the root declares a parent that is installed, so the chain ends at base.
      expect(manifest.parent).toBeTruthy()
      expect(Object.keys(manifests)).toContain(manifest.parent)
    } else {
      expect(manifest.parent).toBeUndefined()
    }
  })

  it.each(['ooo', 'magazine'])('%s declares a wide page template backed by a component', (slug) => {
    expect(manifests[slug].pageTemplates?.wide?.label).toBeTruthy()
    const entry = themes[slug].templates.pageTemplates?.wide
    expect(entry?.label).toBe(manifests[slug].pageTemplates?.wide?.label)
    expect(typeof entry?.component).toBe('function')
  })

  it('recommended appearance defaults live under themeConfiguration', () => {
    for (const slug of ['ooo', 'magazine', 'twentyfive']) {
      const leaves = Object.keys(flattenLeaves(manifests[slug].appearanceDefaults))
      expect(leaves.length).toBeGreaterThan(3)
      expect(leaves.every((path) => path.startsWith('themeConfiguration.'))).toBe(true)
    }
  })

  it('ooo and magazine support search, twentyfive does not set it', () => {
    expect(manifests.ooo.supports.search).toBe(true)
    expect(manifests.magazine.supports.search).toBe(true)
    expect(manifests.twentyfive.supports.search).toBeUndefined()
  })
})

describe('child to parent to base resolution of the real themes', () => {
  const base = resolveTheme('base', themes)

  it('twentyfive reuses every base template, block and the layout', () => {
    const t = resolveTheme('twentyfive', themes)
    expect(t.chain.map((c) => c.slug)).toEqual(['twentyfive', 'base'])
    expect(t.Layout).toBe(base.Layout)
    expect(t.templates.single).toBe(base.templates.single)
    expect(t.templates.home).toBe(base.templates.home)
    expect(t.blocks.text).toBe(base.blocks.text)
    expect(t.supports.search).toBe(false)
  })

  it('ooo overrides layout, templates, 404 and the landing blocks but inherits comments and other blocks', () => {
    const t = resolveTheme('ooo', themes)
    expect(t.chain.map((c) => c.slug)).toEqual(['ooo', 'base'])
    expect(t.Layout).toBe(themes.ooo.Layout)
    expect(t.Layout).not.toBe(base.Layout)
    for (const key of ['home', 'archive', 'search', 'single'] as const) {
      expect(t.templates[key]).toBe(themes.ooo.templates[key])
      expect(t.templates[key]).not.toBe(base.templates[key])
    }
    expect(t.templates.comments).toBe(base.templates.comments)
    expect(t.templates.notFound).toBe(themes.ooo.templates.notFound)
    for (const key of ['hero', 'featureCircles', 'latestPosts', 'coverBanner', 'pullQuote'] as const) {
      expect(t.blocks[key]).toBe(themes.ooo.blocks?.[key])
    }
    expect(t.blocks.text).toBe(base.blocks.text)
    expect(t.supports.search).toBe(true)
  })

  it('magazine overrides the pull quote block only', () => {
    const t = resolveTheme('magazine', themes)
    expect(t.blocks.pullQuote).toBe(themes.magazine.blocks?.pullQuote)
    expect(t.blocks.pullQuote).not.toBe(base.blocks.pullQuote)
    expect(t.blocks.callout).toBe(base.blocks.callout)
    expect(t.Layout).toBe(themes.magazine.Layout)
  })

  it('page templates are the union of the chain with the child winning', () => {
    for (const slug of ['ooo', 'magazine']) {
      const t = resolveTheme(slug, themes)
      expect(Object.keys(t.pageTemplates)).toContain('wide')
      expect(Object.keys(t.pageTemplates)).toContain('default')
      expect(t.pageTemplates.wide.component).toBe(themes[slug].templates.pageTemplates?.wide.component)
    }
    expect(Object.keys(resolveTheme('twentyfive', themes).pageTemplates)).not.toContain('wide')
  })

  it('an unknown or empty slug resolves to base', () => {
    expect(resolveTheme('nope', themes).slug).toBe('base')
    expect(resolveTheme(null, themes).slug).toBe('base')
  })

  it('throws when the registry has no base theme', () => {
    expect(() => resolveTheme('ooo', { ooo: themes.ooo })).toThrow(/no "base" theme/)
  })
})

describe('page template lookup', () => {
  it('uses the stored key, then default, then the theme page template', () => {
    const ooo = resolveTheme('ooo', themes)
    expect(resolvePageTemplate(ooo, 'wide')).toBe(themes.ooo.templates.pageTemplates?.wide.component)
    expect(resolvePageTemplate(ooo, 'unknown')).toBe(ooo.pageTemplates.default.component)
    expect(resolvePageTemplate(ooo, null)).toBe(ooo.pageTemplates.default.component)
    expect(resolvePageTemplate(ooo, undefined)).toBe(ooo.pageTemplates.default.component)

    const noDefault = { ...ooo, pageTemplates: {} }
    expect(resolvePageTemplate(noDefault, 'wide')).toBe(ooo.templates.page)
  })

  it('renderPageTemplate renders the resolved component with the props', () => {
    const ooo = resolveTheme('ooo', themes)
    const props = {
      blocks: ooo.blocks,
      hero: null,
      isDraft: false,
      page: { id: 1, layout: [], title: 'Wide page' },
    } as never
    expect(renderHtml(renderPageTemplate(ooo, 'wide', props))).toContain('data-template="wide"')
    expect(renderHtml(renderPageTemplate(ooo, 'nope', props))).not.toContain('data-template="wide"')
  })
})

describe('registry helpers', () => {
  it('lists theme options for the Themes global', () => {
    expect(themeOptions(manifests)).toEqual(Object.values(manifests).map((m) => ({ label: m.name, value: m.slug })))
  })

  it('page template options: base labels win, default is always present', () => {
    const options = pageTemplateOptions(manifests)
    const byValue = Object.fromEntries(options.map((o) => [o.value, o.label]))
    expect(byValue.default).toBeTruthy()
    expect(byValue.wide).toBeTruthy()
    expect(pageTemplateOptions({}).find((o) => o.value === 'default')).toEqual({ label: 'Default', value: 'default' })
  })

  it('defineTheme falls back to the key as label and defineThemeManifest is the identity', () => {
    const manifest = defineThemeManifest({
      description: 'd',
      name: 'N',
      screenshot: '/s.png',
      slug: 'x',
      supports: { comments: false, menus: [], sidebar: false },
      version: '1.0.0',
    })
    const Comp = () => <p />
    const theme = defineTheme(manifest, { templates: { pageTemplates: {} } })
    expect(theme.templates.pageTemplates).toEqual({})
    const withKey = defineTheme({ ...manifest, pageTemplates: { a: { label: 'A' } } }, { templates: { pageTemplates: { a: Comp } } })
    expect(withKey.templates.pageTemplates?.a).toEqual({ component: Comp, label: 'A' })
    const unlabeled = defineTheme(manifest, { templates: { pageTemplates: { zzz: Comp } as never } })
    expect(unlabeled.templates.pageTemplates?.zzz.label).toBe('zzz')
    expect(themeChain('x', { base: themes.base, x: { ...theme, parent: 'base' } }).map((t) => t.slug)).toEqual(['x', 'base'])
  })
})

describe('resolve.ts constants', () => {
  it('recognises installed theme slugs only', () => {
    expect(DEFAULT_THEME_SLUG).toBe('twentyfive')
    expect(THEME_PREVIEW_COOKIE).toBe('theme-preview')
    expect(isInstalledTheme('ooo')).toBe(true)
    expect(isInstalledTheme('toString')).toBe(false)
    expect(isInstalledTheme('nope')).toBe(false)
    expect(isInstalledTheme(5)).toBe(false)
    expect(isInstalledTheme(undefined)).toBe(false)
  })
})

describe('appearanceMerge edge cases', () => {
  it('flattenLeaves ignores non objects and keeps arrays whole', () => {
    expect(flattenLeaves(null)).toEqual({})
    expect(flattenLeaves('x')).toEqual({})
    expect(flattenLeaves({ a: { b: [1, 2], c: null } })).toEqual({ 'a.b': [1, 2], 'a.c': null })
  })

  it('treats null and empty string as untouched and replaces non objects when deep merging', () => {
    const { applied, patch } = mergeAppearanceDefaults({ a: { x: null, y: '' } }, { a: { x: 1, y: 2 } }, {})
    expect(applied.sort()).toEqual(['a.x', 'a.y'])
    expect(patch).toEqual({ a: { x: 1, y: 2 } })
    expect(deepMerge({ a: 1 }, { a: { b: 2 } })).toEqual({ a: { b: 2 } })
    expect(deepMerge('x', { a: 1 })).toEqual({ a: 1 })
    expect(deepMerge({ a: [1] }, { a: [2] })).toEqual({ a: [2] })
  })

  it('collectFieldDefaults skips function defaults, undefined input and unnamed groups', () => {
    expect(collectFieldDefaults(undefined)).toEqual({})
    const out = collectFieldDefaults([
      { name: 'f', type: 'text', defaultValue: () => 'x' },
      { type: 'row', fields: [{ name: 'r', type: 'text', defaultValue: 1 }] },
      { name: 'g', type: 'group', fields: [{ name: 'h', type: 'group', fields: [{ name: 'i', type: 'text', defaultValue: 'deep' }] }] },
      { type: 'tabs', tabs: [{ name: 't', fields: [{ name: 'u', type: 'text', defaultValue: 'tab' }] }, {}] },
    ])
    expect(out).toEqual({ r: 1, 'g.h.i': 'deep', 't.u': 'tab' })
    expect(collectFieldDefaults([{ type: 'tabs' }], 'p')).toEqual({})
    expect(collectFieldDefaults([{ name: 'z', type: 'text', defaultValue: 'q' }], 'pre')).toEqual({ 'pre.z': 'q' })
  })
})
