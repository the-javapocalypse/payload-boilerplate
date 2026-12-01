import type { MenuRoute } from '@extantape/payload-plugin-menu'

import { pagePathFromDoc } from './utilities/pages'

export const menuRoutes: MenuRoute[] = [{ value: 'home', label: 'Home', href: '/' }]

export function menuDocHref(doc: Record<string, unknown>, collection: string): string | null {
  const slug = typeof doc.slug === 'string' ? doc.slug : ''
  if (!slug) return null
  if (collection === 'pages') return pagePathFromDoc(doc as Parameters<typeof pagePathFromDoc>[0])
  if (collection === 'posts') return `/posts/${slug}`
  if (collection === 'categories') return `/category/${encodeURIComponent(slug)}`
  if (collection === 'tags') return `/tag/${encodeURIComponent(slug)}`
  return null
}
