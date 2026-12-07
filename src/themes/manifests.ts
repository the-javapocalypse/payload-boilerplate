import type { ThemeManifest } from './contract'

/**
 * Helpers over theme METADATA only. Safe to import from the Payload config, collections, globals
 * and endpoints: this file (and `registry.manifests.generated.ts`) must never import components.
 */
export type ThemeManifestRegistry = Record<string, ThemeManifest>

const BASE = 'base'

/** Options for the Pages `template` select: the union of page templates across installed themes. */
export function pageTemplateOptions(registry: ThemeManifestRegistry): { label: string; value: string }[] {
  const options = new Map<string, string>()
  const themes = Object.values(registry)
  // Base first so its labels win, then the rest in registry order.
  const ordered = [...themes.filter((t) => t.slug === BASE), ...themes.filter((t) => t.slug !== BASE)]
  for (const theme of ordered) {
    for (const [value, entry] of Object.entries(theme.pageTemplates ?? {})) {
      if (!options.has(value)) options.set(value, entry.label)
    }
  }
  if (!options.has('default')) options.set('default', 'Default')
  return [...options].map(([value, label]) => ({ label, value }))
}

export function themeOptions(registry: ThemeManifestRegistry): { label: string; value: string }[] {
  return Object.values(registry).map((theme) => ({ label: theme.name, value: theme.slug }))
}
