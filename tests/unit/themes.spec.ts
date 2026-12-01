import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { renderManifests, renderRegistry, renderStyles, scanThemes, sortEntries } from '../../scripts/themes-sync'
import type { ThemeDefinition } from '../../src/themes/contract'
import { pageTemplateOptions } from '../../src/themes/manifests'
import { manifests } from '../../src/themes/registry.manifests.generated'
import { themes as installed } from '../../src/themes/registry.generated'
import {
  resolvePageTemplate,
  resolveTheme,
  themeChain,
  type ThemeRegistry,
} from '../../src/themes/resolveTheme'

const themesDir = path.resolve(__dirname, '../../src/themes')

// Fake components are plain functions; identity is all the resolver cares about.
const fn = (name: string) => Object.assign(() => null, { displayName: name }) as never

function theme(slug: string, extra: Partial<ThemeDefinition> = {}): ThemeDefinition {
  return {
    description: slug,
    name: slug,
    screenshot: `/themes/${slug}/screenshot.png`,
    slug,
    supports: { comments: false, menus: [], sidebar: false },
    templates: {},
    version: '1.0.0',
    ...extra,
  }
}

function fixtureRegistry(): ThemeRegistry {
  return {
    base: theme('base', {
      blocks: { callout: fn('base-callout'), text: fn('base-text') } as never,
      Layout: fn('base-layout'),
      templates: {
        home: fn('base-home'),
        notFound: fn('base-notFound'),
        page: fn('base-page'),
        pageTemplates: {
          default: { component: fn('base-default'), label: 'Default' },
          'full-width': { component: fn('base-full'), label: 'Full width' },
        },
        single: fn('base-single'),
      },
    }),
    middle: theme('middle', {
      parent: 'base',
      blocks: { callout: fn('middle-callout') },
      templates: { single: fn('middle-single') },
    }),
    child: theme('child', {
      parent: 'middle',
      Layout: fn('child-layout'),
      templates: {
        home: fn('child-home'),
        pageTemplates: { magazine: { component: fn('child-magazine'), label: 'Magazine' } },
      },
    }),
  }
}

const name = (component: unknown) => (component as { displayName?: string }).displayName

describe('themeChain', () => {
  it('walks child, parent, then base', () => {
    expect(themeChain('child', fixtureRegistry()).map((t) => t.slug)).toEqual(['child', 'middle', 'base'])
  })

  it('falls back to base for an unknown, empty or missing slug', () => {
    for (const slug of ['nope', '', null, undefined]) {
      expect(themeChain(slug, fixtureRegistry()).map((t) => t.slug)).toEqual(['base'])
    }
  })

  it('appends base when a theme forgets to declare it as parent', () => {
    const registry = fixtureRegistry()
    registry.orphan = theme('orphan')
    expect(themeChain('orphan', registry).map((t) => t.slug)).toEqual(['orphan', 'base'])
  })

  it('survives parent cycles and unknown parents', () => {
    const registry = fixtureRegistry()
    registry.a = theme('a', { parent: 'b' })
    registry.b = theme('b', { parent: 'a' })
    registry.lost = theme('lost', { parent: 'gone' })
    expect(themeChain('a', registry).map((t) => t.slug)).toEqual(['a', 'b', 'base'])
    expect(themeChain('lost', registry).map((t) => t.slug)).toEqual(['lost', 'base'])
  })
})

describe('resolveTheme', () => {
  it('resolves each template with child, parent, base precedence', () => {
    const resolved = resolveTheme('child', fixtureRegistry())
    expect(resolved.slug).toBe('child')
    expect(name(resolved.templates.home)).toBe('child-home')
    expect(name(resolved.templates.single)).toBe('middle-single')
    expect(name(resolved.templates.notFound)).toBe('base-notFound')
  })

  it('resolves the layout and each block renderer through the chain', () => {
    const resolved = resolveTheme('child', fixtureRegistry())
    expect(name(resolved.Layout)).toBe('child-layout')
    expect(name(resolved.blocks.callout)).toBe('middle-callout')
    expect(name(resolved.blocks.text)).toBe('base-text')
    expect(name(resolveTheme('middle', fixtureRegistry()).Layout)).toBe('base-layout')
  })

  it('unions page templates, child entries winning', () => {
    const resolved = resolveTheme('child', fixtureRegistry())
    expect(Object.keys(resolved.pageTemplates).sort()).toEqual(['default', 'full-width', 'magazine'])
    expect(name(resolvePageTemplate(resolved, 'magazine'))).toBe('child-magazine')
  })

  it('renders a page whose template the theme lacks with default', () => {
    const resolved = resolveTheme('middle', fixtureRegistry())
    expect(name(resolvePageTemplate(resolved, 'magazine'))).toBe('base-default')
    expect(name(resolvePageTemplate(resolved, null))).toBe('base-default')
    expect(name(resolvePageTemplate(resolved, 'full-width'))).toBe('base-full')
  })

  it('throws when the registry has no base theme', () => {
    expect(() => resolveTheme('x', { x: theme('x') })).toThrow(/base/)
  })
})

describe('pageTemplateOptions', () => {
  it('is the labelled union across installed themes', () => {
    const registry = Object.fromEntries(
      Object.entries(fixtureRegistry()).map(([slug, t]) => [
        slug,
        { ...t, pageTemplates: Object.fromEntries(Object.entries(t.templates.pageTemplates ?? {}).map(([k, e]) => [k, { label: e.label }])) },
      ]),
    )
    expect(pageTemplateOptions(registry)).toEqual([
      { label: 'Default', value: 'default' },
      { label: 'Full width', value: 'full-width' },
      { label: 'Magazine', value: 'magazine' },
    ])
  })
})

describe('installed themes', () => {
  it('keys every theme by its slug and resolves every template and block for each', () => {
    for (const [key, definition] of Object.entries(installed)) {
      expect(definition.slug).toBe(key)
      const resolved = resolveTheme(key, installed)
      expect(resolved.slug).toBe(key)
      for (const template of ['archive', 'comments', 'home', 'notFound', 'page', 'search', 'single'] as const) {
        expect(resolved.templates[template], `${key}.${template}`).toBeTypeOf('function')
      }
      for (const [type, renderer] of Object.entries(resolved.blocks)) {
        expect(renderer, `${key} block ${type}`).toBeTypeOf('function')
      }
      expect(Object.keys(resolved.pageTemplates)).toEqual(
        expect.arrayContaining(['default', 'full-width', 'landing']),
      )
    }
  })

  it('has base and twentyfive, with twentyfive a child of base', () => {
    expect(Object.keys(installed)).toEqual(expect.arrayContaining(['base', 'twentyfive']))
    expect(installed.twentyfive.parent).toBe('base')
  })
})

describe('magazine theme', () => {
  const magazine = resolveTheme('magazine', installed)
  const base = resolveTheme('base', installed)

  it('is a child of base that overrides layout, home, single and pullQuote', () => {
    expect(installed.magazine.parent).toBe('base')
    expect(magazine.Layout).not.toBe(base.Layout)
    expect(magazine.templates.home).not.toBe(base.templates.home)
    expect(magazine.templates.single).not.toBe(base.templates.single)
    expect(magazine.blocks.pullQuote).not.toBe(base.blocks.pullQuote)
  })

  it('falls back to base for everything else', () => {
    for (const key of ['comments', 'notFound', 'page'] as const) {
      expect(magazine.templates[key], key).toBe(base.templates[key])
    }
    expect(magazine.blocks.callout).toBe(base.blocks.callout)
    expect(magazine.blocks.text).toBe(base.blocks.text)
  })

  it('adds a wide page template on top of the base ones', () => {
    expect(Object.keys(magazine.pageTemplates)).toEqual(
      expect.arrayContaining(['default', 'full-width', 'landing', 'wide']),
    )
    expect(resolvePageTemplate(magazine, 'wide')).not.toBe(resolvePageTemplate(base, 'wide'))
    expect(Object.keys(base.pageTemplates)).not.toContain('wide')
  })

  it('ships a screenshot and appearance defaults', () => {
    expect(existsSync(path.resolve(__dirname, '../../public', installed.magazine.screenshot.slice(1)))).toBe(true)
    expect(installed.magazine.appearanceDefaults).toBeTruthy()
  })
})

describe('registry generation', () => {
  const entries = [
    { hasStyles: true, manifest: 'theme.tsx', slug: 'base' },
    { hasStyles: false, manifest: 'theme.ts', slug: 'zeta' },
    { hasStyles: true, manifest: 'theme.ts', slug: 'alpha-two' },
  ]

  it('sorts base first, then alphabetically', () => {
    expect(sortEntries(entries).map((e) => e.slug)).toEqual(['base', 'alpha-two', 'zeta'])
  })

  it('writes static imports and a slug map, with no CSS in the registry', () => {
    const out = renderRegistry(entries)
    expect(out).toContain("import theme_base from './base/theme'")
    expect(out).toContain("import theme_alphaTwo from './alpha-two/theme'")
    expect(out).toContain('"alpha-two": theme_alphaTwo,')
    expect(out).not.toContain('.css')
    expect(out).toMatch(/AUTO-GENERATED/)
  })

  it('imports only the stylesheets that exist', () => {
    const out = renderStyles(entries)
    expect(out).toContain("import './base/styles.css'")
    expect(out).toContain("import './alpha-two/styles.css'")
    expect(out).not.toContain('zeta')
    expect(renderStyles([entries[1]])).toContain('export {}')
  })

  it('scans theme folders that have a manifest', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'themes-'))
    for (const [slug, file] of [
      ['base', 'theme.tsx'],
      ['one', 'theme.ts'],
    ]) {
      mkdirSync(path.join(dir, slug))
      writeFileSync(path.join(dir, slug, file), '')
      writeFileSync(path.join(dir, slug, 'manifest.ts'), '')
    }
    writeFileSync(path.join(dir, 'one', 'styles.css'), '')
    mkdirSync(path.join(dir, 'not-a-theme'))
    mkdirSync(path.join(dir, 'no-manifest'))
    writeFileSync(path.join(dir, 'no-manifest', 'theme.ts'), '')
    writeFileSync(path.join(dir, 'README.md'), '')
    expect(scanThemes(dir)).toEqual([
      { hasStyles: false, manifest: 'theme.tsx', slug: 'base' },
      { hasStyles: true, manifest: 'theme.ts', slug: 'one' },
    ])
  })

  it('writes a manifests registry that imports only manifest files', () => {
    const out = renderManifests(entries)
    expect(out).toContain("import theme_base from './base/manifest'")
    expect(out).toContain('"alpha-two": theme_alphaTwo,')
    expect(out).not.toMatch(/\/theme['"]/)
    expect(out).not.toContain('.css')
  })

  it('keeps the committed generated files in sync with src/themes', () => {
    const scanned = scanThemes(themesDir)
    expect(readFileSync(path.join(themesDir, 'registry.manifests.generated.ts'), 'utf8')).toBe(renderManifests(scanned))
    expect(readFileSync(path.join(themesDir, 'registry.generated.ts'), 'utf8')).toBe(renderRegistry(scanned))
    expect(readFileSync(path.join(themesDir, 'registry.styles.generated.ts'), 'utf8')).toBe(renderStyles(scanned))
  })
})

describe('manifests registry (config-safe)', () => {
  it('has a manifest for every installed theme, matching the full definition metadata', () => {
    expect(Object.keys(manifests)).toEqual(Object.keys(installed))
    for (const [slug, manifest] of Object.entries(manifests)) {
      expect(manifest.slug).toBe(slug)
      expect(installed[slug].name).toBe(manifest.name)
      expect(Object.keys(installed[slug].templates.pageTemplates ?? {})).toEqual(Object.keys(manifest.pageTemplates ?? {}))
    }
  })

  it('never imports theme components or React, so the Payload config cannot form a cycle', () => {
    const text = readFileSync(path.join(themesDir, 'registry.manifests.generated.ts'), 'utf8')
    expect(text).not.toMatch(/\/theme['"]/)
    expect(text).not.toMatch(/from 'react'|\.tsx|\.css/)
    for (const slug of Object.keys(manifests)) {
      const source = readFileSync(path.join(themesDir, slug, 'manifest.ts'), 'utf8')
      expect(source, `${slug}/manifest.ts`).not.toMatch(/from ['"](react|next|@\/payload\.config)|\.tsx?['"]|\/(theme|blocks|templates|Layout)['"]/)
    }
  })

  it('lets config-side modules load without the component registry', async () => {
    const { pageTemplates } = await import('../../src/collections/Pages')
    expect(pageTemplates.map((o) => o.value)).toEqual(expect.arrayContaining(['default', 'full-width', 'landing', 'wide']))
  })
})
