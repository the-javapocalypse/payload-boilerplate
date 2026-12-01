import type { MenuRoute } from '@extantape/payload-plugin-menu'

export const menuRoutes: MenuRoute[] = [{ value: 'home', label: 'Home', href: '/' }]

export function menuDocHref(doc: Record<string, unknown>, collection: string): string | null {
  const slug = typeof doc.slug === 'string' ? doc.slug : ''
  if (!slug) return null
  if (collection === 'posts') return `/posts/${slug}`
  if (collection === 'categories') return `/?category=${slug}`
  if (collection === 'tags') return `/?tag=${slug}`
  return null
}
