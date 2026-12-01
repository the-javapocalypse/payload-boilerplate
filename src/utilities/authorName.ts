type AuthorLike = { displayName?: string | null; email?: string | null } | number | string | null | undefined

/** Public name for a populated post author; empty when the author is missing or not populated. */
export function authorName(author: AuthorLike): string {
  if (!author || typeof author !== 'object') return ''
  const name = typeof author.displayName === 'string' ? author.displayName.trim() : ''
  return name
}
