import type { Config, Plugin } from 'payload'

/**
 * WordPress-style admin sidebar. Payload builds the nav from `admin.group` and from the ORDER of
 * `config.collections` / `config.globals` (first appearance of a group decides the group's position).
 * Plugins append their own collections after ours and pick their own groups, so this plugin runs LAST:
 * it assigns groups/labels by slug and re-sorts both arrays. No schema is touched (labels, groups and
 * array order only), so no migration is needed.
 */

/** Group order in the sidebar. Groups not listed here land just before Users. */
export const NAV_GROUP_ORDER = ['Posts', 'Media', 'Pages', 'Comments', 'Forms', 'Appearance', 'Ads', 'Users', 'Settings'] as const

type Entry = { group: string; label?: string; slug: string }

/** Position within a group follows this list. */
const COLLECTION_ENTRIES: Entry[] = [
  { group: 'Posts', slug: 'posts' },
  { group: 'Posts', slug: 'categories' },
  { group: 'Posts', slug: 'tags' },
  { group: 'Posts', slug: 'feeds' },
  { group: 'Posts', slug: 'reusable-blocks' },
  { group: 'Posts', slug: 'presets' },
  { group: 'Media', slug: 'media' },
  { group: 'Pages', slug: 'pages' },
  { group: 'Comments', slug: 'comments' },
  { group: 'Forms', slug: 'forms' },
  { group: 'Forms', slug: 'form-submissions' },
  { group: 'Appearance', slug: 'menus' },
  { group: 'Ads', slug: 'ad-slot-types' },
  { group: 'Ads', slug: 'ad-placements' },
  { group: 'Ads', slug: 'ad-creatives' },
  { group: 'Users', slug: 'users' },
  { group: 'Settings', slug: 'redirects' },
]

const GLOBAL_ENTRIES: Entry[] = [
  // "Themes" opens the theme picker (its edit view redirects to /admin/themes).
  { group: 'Appearance', label: 'Themes', slug: 'themes' },
  { group: 'Appearance', label: 'Customize', slug: 'appearance-settings' },
  { group: 'Ads', slug: 'ad-settings' },
  { group: 'Settings', slug: 'site-settings' },
]

export function groupRank(group: string | false | undefined): number {
  const index = (NAV_GROUP_ORDER as readonly string[]).indexOf(String(group))
  if (index >= 0) return index
  return NAV_GROUP_ORDER.indexOf('Users') - 0.5
}

/** Stable sort by group, then by the position listed in `entries` (unlisted slugs keep their relative order, after listed ones). */
export function sortForNav<T extends { slug: string; admin?: { group?: unknown } }>(items: T[], entries: Entry[]): T[] {
  const position = (slug: string) => {
    const at = entries.findIndex((entry) => entry.slug === slug)
    return at < 0 ? entries.length : at
  }
  return items
    .map((item, index) => ({ index, item }))
    .sort((a, b) => {
      const byGroup =
        groupRank(a.item.admin?.group as string | undefined) - groupRank(b.item.admin?.group as string | undefined)
      if (byGroup !== 0) return byGroup
      const byPosition = position(a.item.slug) - position(b.item.slug)
      return byPosition !== 0 ? byPosition : a.index - b.index
    })
    .map(({ item }) => item)
}

export const wordpressNavigation: Plugin = (config: Config): Config => {
  const collections = (config.collections ?? []).map((collection) => {
    const entry = COLLECTION_ENTRIES.find((candidate) => candidate.slug === collection.slug)
    if (!entry) return collection
    return {
      ...collection,
      admin: { ...collection.admin, group: entry.group },
      ...(entry.label ? { labels: { ...collection.labels, plural: entry.label } } : {}),
    }
  })

  const globals = (config.globals ?? []).map((global) => {
    const entry = GLOBAL_ENTRIES.find((candidate) => candidate.slug === global.slug)
    if (!entry) return global
    return {
      ...global,
      admin: { ...global.admin, group: entry.group },
      ...(entry.label ? { label: entry.label } : {}),
    }
  })

  return {
    ...config,
    collections: sortForNav(collections, COLLECTION_ENTRIES),
    globals: sortForNav(globals, GLOBAL_ENTRIES),
  }
}
