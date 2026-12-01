import { unstable_cache } from 'next/cache'
import { cookies, draftMode } from 'next/headers'
import { getPayload } from 'payload'
import { cache } from 'react'

import config from '@/payload.config'
import { CACHE_TAGS } from '@/utilities/cacheTags'

import { themes } from './registry.generated'
import { resolveTheme, type ResolvedTheme } from './resolveTheme'

export * from './resolveTheme'

/** Cookie set by `/next/preview?theme=<slug>`; only honoured while draft mode is on. */
export const THEME_PREVIEW_COOKIE = 'theme-preview'
export const DEFAULT_THEME_SLUG = 'twentyfive'

export function isInstalledTheme(slug: unknown): slug is string {
  return typeof slug === 'string' && Object.hasOwn(themes, slug)
}

async function readThemesGlobal() {
  const payload = await getPayload({ config })
  return payload.findGlobal({ slug: 'themes' })
}

/** Shared across requests; the `themes` tag is cleared by `src/cacheRevalidation.ts`. */
const readThemesGlobalCached = unstable_cache(readThemesGlobal, ['themes-global'], { tags: [CACHE_TAGS.themes] })

/**
 * The active theme for this request, with parent fallback resolved. Reads the `themes` global;
 * in draft mode only, a `theme-preview` cookie overrides it. Unknown slugs resolve to `base`.
 */
export const getActiveTheme = cache(async (): Promise<ResolvedTheme> => {
  const { isEnabled: isDraft } = await draftMode()

  if (isDraft) {
    const preview = (await cookies()).get(THEME_PREVIEW_COOKIE)?.value
    if (isInstalledTheme(preview)) return resolveTheme(preview, themes)
  }

  let slug: string | null | undefined = DEFAULT_THEME_SLUG
  try {
    const global = isDraft ? await readThemesGlobal() : await readThemesGlobalCached()
    // An unset value keeps the default; a stored slug that is no longer installed resolves to base.
    if (global.activeTheme) slug = global.activeTheme
  } catch {
    // The global may not exist yet (migration pending): keep the default theme.
  }
  return resolveTheme(slug, themes)
})
