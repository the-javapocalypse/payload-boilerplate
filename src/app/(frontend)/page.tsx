import { draftMode } from 'next/headers'
import { permanentRedirect } from 'next/navigation'
import React from 'react'

import { AdsAround, adsProp, resolvePageAds, withAdsBody } from '@/ads/resolve'
import { PreviewTools } from '@/frontend/PreviewTools'
import { loadChrome } from '@/frontend/data/chrome'
import { findPageById } from '@/frontend/data/pages'
import { loadPostsIndex } from '@/frontend/data/posts'
import { buildPagination, legacyFilterRedirect, pageHref } from '@/utilities/archives'
import { pageIdOf } from '@/utilities/pages'
import { mediaImage } from '@/utilities/mediaSize'
import { getActiveTheme, renderPageTemplate } from '@/themes/resolve'

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; tag?: string }>
}) {
  const { isEnabled: isDraft } = await draftMode()
  const { category, tag } = await searchParams
  // Old filter URLs (`/?category=x`) moved to the archive routes.
  const redirectTo = legacyFilterRedirect({ category, tag })
  if (redirectTo) permanentRedirect(redirectTo)
  const { chrome, payload, settings } = await loadChrome()
  const theme = await getActiveTheme()
  const { blocks } = theme

  if (settings.homepageDisplays === 'staticPage') {
    const homepageId = pageIdOf(settings.homepage)
    const page = homepageId === null ? undefined : await findPageById(homepageId, payload, isDraft)
    // A missing or unpublished homepage falls back to the post list instead of a 404.
    if (page) {
      const ads = await resolvePageAds({ doc: page, overrides: page.adOverrides, pageType: 'home', path: '/' })
      return (
        <>
          <PreviewTools isDraft={isDraft} visualEditing />
          <AdsAround ads={ads}>
            {renderPageTemplate(theme, page.template, {
              ...adsProp(ads),
              blocks,
              frontPage: { siteTitle: chrome.siteTitle },
              hero: mediaImage(page.hero),
              isDraft,
              page: withAdsBody(page, ads, { isDraft }),
            })}
          </AdsAround>
        </>
      )
    }
  }

  const posts = await loadPostsIndex({ payload, settings })
  const pagination = buildPagination(posts.page, posts.totalPages, (n) => pageHref('/', n))
  const { home: Home } = theme.templates
  const ads = await resolvePageAds({ pageType: 'home', path: '/' })

  return (
    <>
      <PreviewTools isDraft={isDraft} />
      <AdsAround ads={ads}>
        <Home
          {...adsProp(ads)}
          blocks={blocks}
          heading={{ href: '/', text: chrome.siteTitle }}
          isDraft={isDraft}
          pagination={pagination.totalPages > 1 ? pagination : null}
          posts={posts.docs}
          settings={settings}
        />
      </AdsAround>
    </>
  )
}
