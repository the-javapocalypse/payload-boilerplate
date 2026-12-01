import { draftMode } from 'next/headers'
import React from 'react'

import { PreviewTools } from '@/frontend/PreviewTools'
import { loadChrome } from '@/frontend/data/chrome'
import { findPageById } from '@/frontend/data/pages'
import { loadPostsIndex } from '@/frontend/data/posts'
import { pageIdOf } from '@/utilities/pages'
import { mediaImage } from '@/utilities/mediaSize'
import { getActiveTheme, renderPageTemplate } from '@/themes/resolve'

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; tag?: string }>
}) {
  const { isEnabled: isDraft } = await draftMode()
  const { category: categorySlug, tag: tagSlug } = await searchParams
  const { chrome, payload, settings } = await loadChrome()
  const theme = await getActiveTheme()
  const { blocks } = theme

  if (settings.homepageDisplays === 'staticPage') {
    const homepageId = pageIdOf(settings.homepage)
    const page = homepageId === null ? undefined : await findPageById(homepageId, payload, isDraft)
    // A missing or unpublished homepage falls back to the post list instead of a 404.
    if (page) {
      return (
        <>
          <PreviewTools isDraft={isDraft} visualEditing />
          {renderPageTemplate(theme, page.template, {
            blocks,
            hero: mediaImage(page.hero),
            isDraft,
            page,
          })}
        </>
      )
    }
  }

  const posts = await loadPostsIndex({ categorySlug, payload, settings, tagSlug })
  const { home: Home } = theme.templates

  return (
    <>
      <PreviewTools isDraft={isDraft} />
      <Home
        blocks={blocks}
        heading={{ href: '/', text: chrome.siteTitle }}
        isDraft={isDraft}
        posts={posts}
        settings={settings}
      />
    </>
  )
}
