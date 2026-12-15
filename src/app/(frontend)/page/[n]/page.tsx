import type { Metadata } from 'next'
import { draftMode } from 'next/headers'
import { notFound, permanentRedirect } from 'next/navigation'
import React from 'react'

import { AdsAround, adsProp, resolvePageAds } from '@/ads/resolve'
import { PreviewTools } from '@/frontend/PreviewTools'
import { loadChrome } from '@/frontend/data/chrome'
import { loadPostsIndex } from '@/frontend/data/posts'
import { getActiveTheme } from '@/themes/resolve'
import { buildPagination, pageHref, parsePageNumber } from '@/utilities/archives'

type Args = { params: Promise<{ n: string }> }

export async function generateMetadata({ params }: Args): Promise<Metadata> {
  const { n } = await params
  const { chrome } = await loadChrome()
  return { robots: { follow: true, index: false }, title: `Page ${n} — ${chrome.siteTitle}` }
}

/** `/page/<n>` of the main blog index. Page 1 is `/`. */
export default async function PostsIndexPage({ params }: Args) {
  const pageNumber = parsePageNumber((await params).n)
  if (pageNumber === null) notFound()
  if (pageNumber === 1) permanentRedirect('/')

  const { isEnabled: isDraft } = await draftMode()
  const { chrome, payload, settings } = await loadChrome()
  // With a static homepage the blog lives at the posts page path, not here.
  if (settings.homepageDisplays === 'staticPage') notFound()

  const posts = await loadPostsIndex({ page: pageNumber, payload, settings })
  if (pageNumber > posts.totalPages) notFound()
  const pagination = buildPagination(posts.page, posts.totalPages, (n) => pageHref('/', n))
  const theme = await getActiveTheme()
  const { home: Home } = theme.templates
  const ads = await resolvePageAds({ pageType: 'posts-index', path: `/page/${pageNumber}` })

  return (
    <>
      <PreviewTools isDraft={isDraft} />
      <AdsAround ads={ads}>
        <Home
          {...adsProp(ads)}
          blocks={theme.blocks}
          heading={{ href: '/', text: chrome.siteTitle }}
          isDraft={isDraft}
          pagination={pagination}
          posts={posts.docs}
          settings={settings}
        />
      </AdsAround>
    </>
  )
}
