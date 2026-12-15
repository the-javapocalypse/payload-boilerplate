import type { Metadata } from 'next'
import { draftMode } from 'next/headers'
import { notFound, permanentRedirect } from 'next/navigation'
import React, { cache } from 'react'

import { AdsAround, adsProp, resolvePageAds } from '@/ads/resolve'
import { PreviewTools } from '@/frontend/PreviewTools'
import { loadChrome } from '@/frontend/data/chrome'
import {
  findAuthor,
  findCategoryTree,
  findTag,
  taxonomyWhere,
  type PublicAuthor,
} from '@/frontend/data/archives'
import { getViewer, postsPerPage, queryPosts } from '@/frontend/data/posts'
import type { ArchiveKind } from '@/themes/contract'
import { getActiveTheme } from '@/themes/resolve'
import {
  buildPagination,
  dateArchiveLabel,
  pageHref,
  parseDateArchive,
} from '@/utilities/archives'

export type ArchiveRequest =
  | { kind: 'author' | 'category' | 'tag'; slug: string }
  | { kind: 'date'; month: string; year: string }

function decode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/** Canonical path of page 1 of an archive. */
export function archiveBasePath(request: ArchiveRequest): string {
  return request.kind === 'date'
    ? `/${request.year}/${request.month}`
    : `/${request.kind}/${encodeURIComponent(decode(request.slug))}`
}

const LABELS: Record<ArchiveKind, string> = {
  author: 'Author',
  category: 'Category',
  date: 'Month',
  tag: 'Tag',
}

type Loaded = {
  author?: PublicAuthor
  /** Set for category archives: feeds the ad targeting and category rules. */
  category?: { id: string; parent?: unknown; slug: string }
  description?: string
  posts: Awaited<ReturnType<typeof queryPosts>>
  title: string
}

/** Looks up the term and its posts. Null means 404. Cached so metadata and page share the work. */
const loadArchiveCached = cache(async (key: string, page: number): Promise<Loaded | null> => {
  const request = JSON.parse(key) as ArchiveRequest
  const { payload, settings } = await loadChrome()
  const user = await getViewer()
  const limit = postsPerPage(settings)
  const list = (where: Parameters<typeof queryPosts>[0]['where']) =>
    queryPosts({ limit, page, payload, user, where })

  if (request.kind === 'date') {
    const range = parseDateArchive(request.year, request.month)
    if (!range) return null
    const posts = await list(taxonomyWhere.date(range.start, range.end))
    // Like WordPress, a month with no posts is a 404 (also stops crawlers walking endless empty months).
    if (posts.totalDocs === 0) return null
    return { posts, title: dateArchiveLabel(range) }
  }

  if (request.kind === 'category') {
    const tree = await findCategoryTree(payload, decode(request.slug))
    if (!tree) return null
    return {
      category: { id: tree.category.id, parent: tree.category.parent, slug: tree.category.slug },
      description: tree.category.description?.trim() || undefined,
      posts: await list(taxonomyWhere.category(tree.ids)),
      title: tree.category.name,
    }
  }
  if (request.kind === 'tag') {
    const tag = await findTag(payload, decode(request.slug))
    if (!tag) return null
    return { posts: await list(taxonomyWhere.tag(tag.id)), title: tag.name }
  }
  if (request.kind === 'author') {
    const author = await findAuthor(payload, decode(request.slug))
    if (!author) return null
    const posts = await list(taxonomyWhere.author(author.id))
    // Like WordPress, someone with nothing to show has no author page (also avoids listing every account).
    if (posts.totalDocs === 0) return null
    return { author, description: author.bio ?? undefined, posts, title: author.name }
  }
  return null
})

const loadArchive = (request: ArchiveRequest, page: number) =>
  loadArchiveCached(JSON.stringify(request), page)

export async function archiveMetadata(request: ArchiveRequest, page: number): Promise<Metadata> {
  const [{ chrome }, loaded] = await Promise.all([loadChrome(), loadArchive(request, page)])
  if (!loaded) return { title: chrome.siteTitle }
  const paged = page > 1 ? ` (page ${page})` : ''
  return {
    description: loaded.description,
    robots: page > 1 ? { follow: true, index: false } : undefined,
    title: `${LABELS[request.kind]}: ${loaded.title}${paged} — ${chrome.siteTitle}`,
  }
}

/** Renders an archive page. `page` of 1 requested through `/page/1` redirects to the base path. */
export async function ArchiveRoute({
  explicitPageOne = false,
  page,
  request,
}: {
  explicitPageOne?: boolean
  page: number
  request: ArchiveRequest
}) {
  const base = archiveBasePath(request)
  if (explicitPageOne) permanentRedirect(base)

  const loaded = await loadArchive(request, page)
  if (!loaded) notFound()
  const { posts } = loaded
  if (page > 1 && page > posts.totalPages) notFound()

  const { isEnabled: isDraft } = await draftMode()
  const { settings } = await loadChrome()
  const theme = await getActiveTheme()
  const { archive: Archive } = theme.templates
  const pagination = buildPagination(posts.page, posts.totalPages, (n) => pageHref(base, n))

  const ads = await resolvePageAds({
    categories: loaded.category,
    pageType: request.kind,
    path: page > 1 ? pageHref(base, page) : base,
  })

  return (
    <>
      <PreviewTools isDraft={isDraft} />
      <AdsAround ads={ads}>
        <Archive
          {...adsProp(ads)}
          author={loaded.author}
          blocks={theme.blocks}
          description={loaded.description}
          isDraft={isDraft}
          kind={request.kind}
          label={LABELS[request.kind]}
          pagination={pagination.totalPages > 1 ? pagination : null}
          posts={posts.docs}
          settings={settings}
          title={loaded.title}
        />
      </AdsAround>
    </>
  )
}
