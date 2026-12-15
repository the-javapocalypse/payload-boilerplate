import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  CollectionConfig,
  GlobalAfterChangeHook,
  GlobalConfig,
  Plugin,
} from 'payload'

import { CACHE_TAGS, revalidateTags } from './utilities/cacheTags'
import { clearOverrides } from './utilities/siteSettingsPreview'

/** Globals and collections whose reads are cached across requests, and the tag each one clears. */
const GLOBAL_TAGS: Record<string, string[]> = {
  'ad-settings': [CACHE_TAGS.ads],
  'appearance-settings': [CACHE_TAGS.appearance],
  'site-settings': [CACHE_TAGS.settings],
  themes: [CACHE_TAGS.themes],
}
const COLLECTION_TAGS: Record<string, string[]> = {
  'ad-creatives': [CACHE_TAGS.ads],
  'ad-placements': [CACHE_TAGS.ads],
  'ad-slot-types': [CACHE_TAGS.ads],
  // The logo and site icon are media documents read through site settings.
  media: [CACHE_TAGS.settings, CACHE_TAGS.ads],
  menus: [CACHE_TAGS.menus],
}
/** Docs a menu can link to: a changed title, slug, status or page path changes the resolved menu. */
const MENU_TARGETS = ['posts', 'pages', 'categories', 'tags']

type Snapshot = { _status?: unknown; breadcrumbs?: unknown; name?: unknown; slug?: unknown; title?: unknown } | null | undefined

/** The fields that decide a menu entry's label and href. */
const menuFingerprint = (doc: Snapshot): string =>
  JSON.stringify(doc ? [doc.slug, doc.title, doc.name, doc._status, doc.breadcrumbs] : null)

const afterChange =
  (tags: string[]): CollectionAfterChangeHook & GlobalAfterChangeHook =>
  ({ doc }) => {
    revalidateTags(...tags)
    // A save makes any unsaved live-preview values obsolete.
    if (tags.includes(CACHE_TAGS.settings)) clearOverrides()
    return doc
  }

const afterDelete =
  (tags: string[]): CollectionAfterDeleteHook =>
  ({ doc }) => {
    revalidateTags(...tags)
    return doc
  }

const menuTargetAfterChange: CollectionAfterChangeHook = ({ doc, previousDoc }) => {
  if (menuFingerprint(doc) !== menuFingerprint(previousDoc)) revalidateTags(CACHE_TAGS.menus)
  return doc
}

const menuTargetAfterDelete: CollectionAfterDeleteHook = ({ doc }) => {
  revalidateTags(CACHE_TAGS.menus)
  return doc
}

function withCollectionHooks(collection: CollectionConfig): CollectionConfig {
  const tags = COLLECTION_TAGS[collection.slug]
  const change = tags ? afterChange(tags) : MENU_TARGETS.includes(collection.slug) ? menuTargetAfterChange : null
  const remove = tags ? afterDelete(tags) : MENU_TARGETS.includes(collection.slug) ? menuTargetAfterDelete : null
  if (!change || !remove) return collection
  return {
    ...collection,
    hooks: {
      ...collection.hooks,
      afterChange: [...(collection.hooks?.afterChange ?? []), change],
      afterDelete: [...(collection.hooks?.afterDelete ?? []), remove],
    },
  }
}

function withGlobalHooks(global: GlobalConfig): GlobalConfig {
  const tags = GLOBAL_TAGS[global.slug]
  if (!tags) return global
  return {
    ...global,
    hooks: { ...global.hooks, afterChange: [...(global.hooks?.afterChange ?? []), afterChange(tags)] },
  }
}

/**
 * Invalidates the cross-request caches in `src/frontend/data` when the data behind them changes.
 * Must run after the plugins that add `menus` and `appearance-settings`.
 */
export const cacheRevalidation: Plugin = (incoming) => ({
  ...incoming,
  collections: (incoming.collections ?? []).map(withCollectionHooks),
  globals: (incoming.globals ?? []).map(withGlobalHooks),
})
