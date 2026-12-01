type PreviewSearchParams = {
  path: string
  previewSecret: string
}

function previewDocumentPath(slug: string | null | undefined, id?: number | string | null): string {
  const trimmed = typeof slug === 'string' ? slug.trim() : ''
  const path = trimmed ? `/posts/${trimmed}` : '/posts/untitled'
  if (id === null || id === undefined || id === '') return path
  return `${path}?id=${encodeURIComponent(String(id))}`
}

export function generatePreviewPath(
  slug: string | null | undefined,
  id?: number | string | null,
): string {
  const params = new URLSearchParams({
    path: previewDocumentPath(slug, id),
    previewSecret: process.env.PREVIEW_SECRET || '',
  } satisfies PreviewSearchParams)

  return `/next/preview?${params.toString()}`
}

export function generateHomePreviewPath(): string {
  const params = new URLSearchParams({
    path: '/',
    previewSecret: process.env.PREVIEW_SECRET || '',
  } satisfies PreviewSearchParams)

  return `/next/preview?${params.toString()}`
}

/** Preview URL for a page. An empty path uses `/untitled`; a known id is appended as `?id=` for the draft fallback. */
export function generatePagePreviewPath(
  path: string | null | undefined,
  id?: number | string | null,
): string {
  const trimmed = typeof path === 'string' ? path.trim() : ''
  const base = trimmed && trimmed !== '/' ? (trimmed.startsWith('/') ? trimmed : `/${trimmed}`) : '/untitled'
  const withId =
    id === null || id === undefined || id === '' ? base : `${base}?id=${encodeURIComponent(String(id))}`
  const params = new URLSearchParams({
    path: withId,
    previewSecret: process.env.PREVIEW_SECRET || '',
  } satisfies PreviewSearchParams)

  return `/next/preview?${params.toString()}`
}
