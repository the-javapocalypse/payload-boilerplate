import type { Metadata } from 'next'
import { draftMode } from 'next/headers'
import { notFound, permanentRedirect } from 'next/navigation'
import React from 'react'

import { PreviewTools } from '@/frontend/PreviewTools'
import { loadChrome } from '@/frontend/data/chrome'
import { searchContent } from '@/frontend/data/archives'
import { getViewer, postsPerPage } from '@/frontend/data/posts'
import { getActiveTheme } from '@/themes/resolve'
import { buildPagination, pageHref, parsePageNumber } from '@/utilities/archives'

type Args = { searchParams: Promise<{ page?: string | string[]; q?: string | string[] }> }

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value)?.trim().slice(0, 200) ?? ''

export async function generateMetadata({ searchParams }: Args): Promise<Metadata> {
  const { q } = await searchParams
  const query = first(q)
  const { chrome } = await loadChrome()
  return {
    robots: { follow: true, index: false },
    title: query ? `Search: ${query} — ${chrome.siteTitle}` : `Search — ${chrome.siteTitle}`,
  }
}

export default async function SearchPage({ searchParams }: Args) {
  const params = await searchParams
  const query = first(params.q)
  const rawPage = first(params.page)
  const page = rawPage ? parsePageNumber(rawPage) : 1
  if (page === null) notFound()
  if (rawPage && page === 1) permanentRedirect(pageHref('/search', 1, { query: { q: query } }))

  const { isEnabled: isDraft } = await draftMode()
  const { payload, settings } = await loadChrome()
  const limit = postsPerPage(settings)
  const found = query
    ? await searchContent({ limit, page, payload, query, user: await getViewer(payload) })
    : { page: 1, results: [], totalDocs: 0, totalPages: 0 }
  if (page > 1 && page > found.totalPages) notFound()

  const pagination = buildPagination(found.page, found.totalPages, (n) =>
    pageHref('/search', n, { query: { q: query }, style: 'query' }),
  )
  const theme = await getActiveTheme()
  const { search: Search } = theme.templates

  return (
    <>
      <PreviewTools isDraft={isDraft} />
      <Search
        blocks={theme.blocks}
        isDraft={isDraft}
        pagination={pagination.totalPages > 1 ? pagination : null}
        query={query}
        results={found.results}
        settings={settings}
        totalResults={found.totalDocs}
      />
    </>
  )
}
