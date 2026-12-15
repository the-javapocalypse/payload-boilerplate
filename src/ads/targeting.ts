import type { AdPageType, Targeting } from './types'

const MAX_LENGTH = 41

/** Lower-cases, strips `" , ; < > '` and caps at 41 characters (spec section 3). */
export function cleanTargetingValue(value: string): string {
  return value
    .toLowerCase()
    .replace(/["',;<>]/g, '')
    .trim()
    .slice(0, MAX_LENGTH)
    .trim()
}

/** A category with its ancestors (root first) already resolved. */
export type AdCategory = {
  id: string
  /** Slugs of the ancestors, root first. */
  parentSlugs?: string[]
  slug: string
}

export const HOME_TARGETING: Targeting = {
  artid: '00000',
  cat: 'home-home',
  parent: '',
  sect: 'home',
  sub: '',
  url: '/',
}

/** Section string: each category preceded by its ancestors (root first), de-duplicated, space-joined. */
export function sectFor(categories: AdCategory[]): string {
  const slugs: string[] = []
  for (const category of categories) {
    for (const slug of [...(category.parentSlugs ?? []), category.slug]) {
      const clean = cleanTargetingValue(slug)
      if (clean && !slugs.includes(clean)) slugs.push(clean)
    }
  }
  return cleanTargetingValue(slugs.join(' '))
}

/** Path part of a URL, without query or hash. */
export function pathOnly(path: string): string {
  const cut = path.split(/[?#]/)[0] || '/'
  return cut.startsWith('/') ? cut : `/${cut}`
}

/**
 * Page-level key-values. `categories` are the post's categories, or the one category of a category
 * archive (with `docId` = that category's id). Other archives and search use the page type as the
 * section and `00000` as the id.
 */
export function buildTargeting({
  categories = [],
  docId,
  pageType,
  path,
}: {
  categories?: AdCategory[]
  docId?: string | null
  pageType: AdPageType
  path: string
}): Targeting {
  if (pageType === 'home') return { ...HOME_TARGETING }
  const url = pathOnly(path)

  if (pageType === 'post') {
    return {
      artid: docId ? cleanTargetingValue(String(docId)) : '00000',
      cat: cleanTargetingValue(categories[0]?.slug ?? 'post'),
      parent: '',
      sect: sectFor(categories) || 'post',
      sub: '',
      url,
    }
  }

  if (pageType === 'category' && categories[0]) {
    return {
      artid: cleanTargetingValue(String(categories[0].id)),
      cat: cleanTargetingValue(categories[0].slug),
      parent: '',
      sect: sectFor([categories[0]]),
      sub: '',
      url,
    }
  }

  return {
    artid: pageType === 'page' && docId ? cleanTargetingValue(String(docId)) : '00000',
    cat: pageType,
    parent: '',
    sect: pageType,
    sub: '',
    url,
  }
}
