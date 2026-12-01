import { draftMode } from 'next/headers'
import { getPayload } from 'payload'
import React from 'react'

import config from '@/payload.config'
import { siteConfig } from '@/site.config'
import { pageIdOf } from '@/utilities/pages'

import { findPageById } from './pageLookup'
import { PageView } from './PageView'
import { PostsIndex } from './PostsIndex'

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; tag?: string }>
}) {
  const { isEnabled: isDraft } = await draftMode()
  const { category: categorySlug, tag: tagSlug } = await searchParams
  const payload = await getPayload({ config: await config })
  const settings = await payload.findGlobal({ slug: 'site-settings' })
  const siteTitle =
    typeof settings.siteTitle === 'string' && settings.siteTitle.trim()
      ? settings.siteTitle
      : siteConfig.name

  if (settings.homepageDisplays === 'staticPage') {
    const homepageId = pageIdOf(settings.homepage)
    const page = homepageId === null ? undefined : await findPageById(homepageId, payload, isDraft)
    // A missing or unpublished homepage falls back to the post list instead of a 404.
    if (page) return <PageView isDraft={isDraft} page={page} />
  }

  return (
    <PostsIndex
      categorySlug={categorySlug}
      heading={{ href: '/', text: siteTitle }}
      isDraft={isDraft}
      payload={payload}
      settings={settings}
      tagSlug={tagSlug}
    />
  )
}
