import type { Metadata } from 'next'
import { draftMode } from 'next/headers'
import { notFound, permanentRedirect, redirect } from 'next/navigation'
import { getPayload } from 'payload'
import React from 'react'

import { loadChrome } from '@/frontend/data/chrome'
import { firstSearchParam, resolvePage } from '@/frontend/data/pages'
import { loadPostsIndex } from '@/frontend/data/posts'
import { buildPagination, legacyFilterRedirect, pageHref, splitPageSuffix } from '@/utilities/archives'
import { AdsAround, adsProp, resolvePageAds, withAdsBody } from '@/ads/resolve'
import { PreviewTools } from '@/frontend/PreviewTools'
import config from '@/payload.config'
import type { Media } from '@/payload-types'
import { siteConfig } from '@/site.config'
import { getActiveTheme, renderPageTemplate } from '@/themes/resolve'
import { mediaImage as heroImage } from '@/utilities/mediaSize'
import { pageIdOf, pathFromSegments } from '@/utilities/pages'

export type CatchAllArgs = {
  params: Promise<{ slug: string[] }>
  searchParams: Promise<{ category?: string; id?: string | string[]; tag?: string }>
}
type Args = CatchAllArgs

function mediaImage(media: string | Media | null | undefined): { alt: string; url: string } | null {
  if (!media || typeof media === 'string' || !media.url) return null
  if (media.mimeType && !media.mimeType.startsWith('image/')) return null
  return { alt: media.alt, url: media.url }
}

export async function catchAllMetadata({ params, searchParams }: Args): Promise<Metadata> {
  const { slug } = await params
  const { id } = await searchParams
  const { isEnabled: isDraft } = await draftMode()
  const payload = await getPayload({ config: await config })
  const page = await resolvePage(pathFromSegments(slug), firstSearchParam(id), payload, isDraft)

  if (!page) return { title: siteConfig.name }

  const title = page.meta?.title || page.title
  const description = page.meta?.description || undefined
  const image = mediaImage(page.meta?.image)

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: image ? [{ url: image.url, alt: image.alt }] : undefined,
    },
  }
}

export async function CatchAll({ params, searchParams }: Args) {
  const { slug } = await params
  const { category, id, tag } = await searchParams
  const { isEnabled: isDraft } = await draftMode()
  const { chrome, payload, settings } = await loadChrome()
  const theme = await getActiveTheme()
  const { blocks } = theme
  let path = pathFromSegments(slug)
  let page = await resolvePage(path, firstSearchParam(id), payload, isDraft)
  let pageNumber = 1

  // `<posts page path>/page/<n>`: only when no real page lives at the full path.
  if (!page) {
    const suffix = splitPageSuffix(slug)
    if (suffix && suffix.rest.length) {
      const basePath = pathFromSegments(suffix.rest)
      const parent = await resolvePage(basePath, null, payload, isDraft)
      if (
        parent &&
        settings.homepageDisplays === 'staticPage' &&
        pageIdOf(settings.postsPage) === parent.id
      ) {
        if (suffix.page === 1) permanentRedirect(basePath)
        page = parent
        path = basePath
        pageNumber = suffix.page
      }
    }
  }

  if (!page) {
    if (!isDraft) notFound()
    return (
      <>
        <PreviewTools isDraft visualEditing />
        {renderPageTemplate(theme, 'default', { blocks, hero: null, isDraft: true, page: null })}
      </>
    )
  }

  // When Reading settings show a static homepage, the "posts page" lists the latest posts.
  if (
    settings.homepageDisplays === 'staticPage' &&
    pageIdOf(settings.postsPage) !== null &&
    pageIdOf(settings.postsPage) === page.id
  ) {
    const redirectTo = legacyFilterRedirect({ category, tag })
    if (redirectTo) permanentRedirect(redirectTo)
    const posts = await loadPostsIndex({ page: pageNumber, payload, settings })
    if (pageNumber > 1 && pageNumber > posts.totalPages) notFound()
    const pagination = buildPagination(posts.page, posts.totalPages, (n) => pageHref(path, n))
    const { home: Home } = theme.templates
    const ads = await resolvePageAds({ pageType: 'posts-index', path: pageHref(path, pageNumber) })
    return (
      <>
        <PreviewTools isDraft={isDraft} />
        <AdsAround ads={ads}>
          <Home
            {...adsProp(ads)}
            blocks={blocks}
            heading={{ href: path, text: page.title }}
            isDraft={isDraft}
            pagination={pagination.totalPages > 1 ? pagination : null}
            posts={posts.docs}
            settings={settings}
          />
        </AdsAround>
      </>
    )
  }

  // The static front page lives at `/`; its own path redirects there (temporarily: the Reading
  // setting can change). Draft mode (live preview of the document) renders it in place.
  const isFrontPage =
    settings.homepageDisplays === 'staticPage' && pageIdOf(settings.homepage) === page.id
  if (isFrontPage && !isDraft) redirect('/')

  const ads = await resolvePageAds({
    doc: page,
    overrides: page.adOverrides,
    pageType: isFrontPage ? 'home' : 'page',
    path: isFrontPage ? '/' : path,
  })

  return (
    <>
      <PreviewTools isDraft={isDraft} visualEditing />
      <AdsAround ads={ads}>
        {renderPageTemplate(theme, page.template, {
          ...adsProp(ads),
          blocks,
          ...(isFrontPage ? { frontPage: { siteTitle: chrome.siteTitle } } : {}),
          hero: heroImage(page.hero),
          isDraft,
          page: withAdsBody(page, ads, { isDraft }),
        })}
      </AdsAround>
    </>
  )
}
