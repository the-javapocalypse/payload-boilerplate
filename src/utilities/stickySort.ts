type Sortable = { sticky?: boolean | null; publishedAt?: string | null }

/** Sticky posts first, then newest `publishedAt` first. Stable; does not mutate. */
export function stickyFirst<T extends Sortable>(posts: readonly T[]): T[] {
  const time = (post: T) => (post.publishedAt ? Date.parse(post.publishedAt) || 0 : 0)
  return [...posts].sort((a, b) => {
    const sticky = Number(Boolean(b.sticky)) - Number(Boolean(a.sticky))
    return sticky !== 0 ? sticky : time(b) - time(a)
  })
}
