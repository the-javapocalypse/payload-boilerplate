import type { Post } from '@/payload-types'

/** Display title of a post in lists: password posts read "Protected: <title>". */
export function postTitle(post: Pick<Post, 'title' | 'visibility'>): string {
  return post.visibility === 'password' ? `Protected: ${post.title}` : post.title
}

export function postHref(post: Pick<Post, 'slug'>): string {
  return `/posts/${post.slug}`
}

/** Name of a post's first (populated) category, for the small label above a card title. */
export function primaryCategory(post: Pick<Post, 'categories'>): string | null {
  for (const category of post.categories ?? []) {
    if (category && typeof category === 'object' && category.name) return category.name
  }
  return null
}

/** Splits a multi-line caption field into trimmed, non-empty lines. */
export function captionLines(value: string | null | undefined): string[] {
  return (value ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}
