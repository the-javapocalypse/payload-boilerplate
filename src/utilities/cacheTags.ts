import { revalidateTag } from 'next/cache'

/** Cache tags for data that is read on every public request but changes rarely. */
export const CACHE_TAGS = {
  ads: 'ads',
  appearance: 'appearance-settings',
  menus: 'menus',
  settings: 'site-settings',
  themes: 'themes',
} as const

/**
 * Drops cached entries with these tags. Outside a Next request (tests, scripts, `next build` seed)
 * there is no incremental cache to drop, so errors are swallowed like in `slugRedirects`.
 */
export function revalidateTags(...tags: string[]): void {
  for (const tag of tags) {
    try {
      revalidateTag(tag, { expire: 0 })
    } catch {
      // no Next incremental cache here
    }
  }
}
