import { createElement, type ReactElement } from 'react'

import type {
  BlockRenderers,
  BaseThemeDefinition,
  PageTemplateEntry,
  PageTemplateProps,
  ResolvedBlockRenderers,
  ThemeDefinition,
  ThemeTemplates,
} from './contract'

export const BASE_THEME_SLUG = 'base'

export type ThemeRegistry = Record<string, ThemeDefinition>

/** A theme with every template, block and layout resolved through its parent chain. */
export type ResolvedTheme = {
  /** The theme and its ancestors, child first, ending at `base`. */
  chain: ThemeDefinition[]
  definition: ThemeDefinition
  slug: string
} & Pick<BaseThemeDefinition, 'Layout'> & {
    blocks: ResolvedBlockRenderers
    /** Selectable page templates: the union across the chain, child entries winning. */
    pageTemplates: Record<string, PageTemplateEntry>
    templates: Omit<ThemeTemplates, 'pageTemplates'>
  }

/**
 * The theme followed by its parents, ending at `base`. An unknown slug resolves to `base`.
 * Unknown parents and cycles are cut off; `base` is always appended last.
 */
export function themeChain(slug: string | null | undefined, registry: ThemeRegistry): ThemeDefinition[] {
  const chain: ThemeDefinition[] = []
  const seen = new Set<string>()
  let current: string | undefined = slug && registry[slug] ? slug : BASE_THEME_SLUG

  while (current && registry[current] && !seen.has(current)) {
    seen.add(current)
    chain.push(registry[current])
    current = registry[current].parent
  }

  const base = registry[BASE_THEME_SLUG]
  if (base && !seen.has(BASE_THEME_SLUG)) chain.push(base)
  return chain
}

/** First definition in the chain (child first) for which `pick` returns a value. */
function firstOf<T>(chain: ThemeDefinition[], pick: (theme: ThemeDefinition) => T | undefined): T | undefined {
  for (const theme of chain) {
    const value = pick(theme)
    if (value !== undefined) return value
  }
  return undefined
}

const TEMPLATE_KEYS = ['archive', 'comments', 'home', 'notFound', 'page', 'search', 'single'] as const

export function resolveTheme(slug: string | null | undefined, registry: ThemeRegistry): ResolvedTheme {
  const chain = themeChain(slug, registry)
  const root = chain[chain.length - 1] as BaseThemeDefinition | undefined
  if (!root || root.slug !== BASE_THEME_SLUG) {
    throw new Error(`Theme registry has no "${BASE_THEME_SLUG}" theme`)
  }

  const templates = {} as Record<(typeof TEMPLATE_KEYS)[number], unknown>
  for (const key of TEMPLATE_KEYS) {
    templates[key] = firstOf(chain, (theme) => theme.templates[key])
  }

  const blocks: BlockRenderers = {}
  for (const type of Object.keys(root.blocks) as (keyof ResolvedBlockRenderers)[]) {
    // Each lookup is by the same key, so the renderer matches its block type.
    ;(blocks as Record<string, unknown>)[type] = firstOf(chain, (theme) => theme.blocks?.[type])
  }

  const pageTemplates: Record<string, PageTemplateEntry> = {}
  for (const theme of [...chain].reverse()) {
    Object.assign(pageTemplates, theme.templates.pageTemplates)
  }

  return {
    blocks: blocks as ResolvedBlockRenderers,
    chain,
    definition: chain[0],
    Layout: firstOf(chain, (theme) => theme.Layout) ?? root.Layout,
    pageTemplates,
    slug: chain[0].slug,
    templates: templates as ResolvedTheme['templates'],
  }
}

/** Page template component for a stored `template` value. Unknown keys fall back to `default`. */
export function resolvePageTemplate(
  theme: ResolvedTheme,
  key: string | null | undefined,
): PageTemplateEntry['component'] {
  return (
    (key ? theme.pageTemplates[key]?.component : undefined) ??
    theme.pageTemplates.default?.component ??
    theme.templates.page
  )
}

/** Renders the page template for a stored `template` value (unknown keys use `default`). */
export function renderPageTemplate(
  theme: ResolvedTheme,
  key: string | null | undefined,
  props: PageTemplateProps,
): ReactElement {
  return createElement(resolvePageTemplate(theme, key), props)
}

/** Options for the Pages `template` select: the union of page templates across installed themes. */
export function pageTemplateOptions(registry: ThemeRegistry): { label: string; value: string }[] {
  const options = new Map<string, string>()
  const themes = Object.values(registry)
  // Base first so its labels win, then the rest in registry order.
  const ordered = [...themes.filter((t) => t.slug === BASE_THEME_SLUG), ...themes.filter((t) => t.slug !== BASE_THEME_SLUG)]
  for (const theme of ordered) {
    for (const [value, entry] of Object.entries(theme.templates.pageTemplates ?? {})) {
      if (!options.has(value)) options.set(value, entry.label)
    }
  }
  if (!options.has('default')) options.set('default', 'Default')
  return [...options].map(([value, label]) => ({ label, value }))
}

export function themeOptions(registry: ThemeRegistry): { label: string; value: string }[] {
  return Object.values(registry).map((theme) => ({ label: theme.name, value: theme.slug }))
}
