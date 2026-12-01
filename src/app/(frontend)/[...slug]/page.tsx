import type { Metadata } from 'next'
import { draftMode } from 'next/headers'
import { notFound } from 'next/navigation'
import { getPayload } from 'payload'
import React from 'react'

import { loadChrome } from '@/frontend/data/chrome'
import { firstSearchParam, resolvePage } from '@/frontend/data/pages'
import { loadPostsIndex } from '@/frontend/data/posts'
import { PreviewTools } from '@/frontend/PreviewTools'
import config from '@/payload.config'
import type { Media } from '@/payload-types'
import { siteConfig } from '@/site.config'
import { getActiveTheme, renderPageTemplate } from '@/themes/resolve'
import { mediaImage as heroImage } from '@/utilities/mediaSize'
import { pageIdOf, pathFromSegments } from '@/utilities/pages'

type Args = {
  params: Promise<{ slug: string[] }>
  searchParams: Promise<{ category?: string; id?: string | string[]; tag?: string }>
}

function mediaImage(media: number | Media | null | undefined): { alt: string; url: string } | null {
  if (!media || typeof media === 'number' || !media.url) return null
  return { alt: media.alt, url: media.url }
}

export async function generateMetadata({ params, searchParams }: Args): Promise<Metadata> {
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

export default async function CatchAllPage({ params, searchParams }: Args) {
  const { slug } = await params
  const { category, id, tag } = await searchParams
  const { isEnabled: isDraft } = await draftMode()
  const { payload, settings } = await loadChrome()
  const theme = await getActiveTheme()
  const { blocks } = theme
  const path = pathFromSegments(slug)
  const page = await resolvePage(path, firstSearchParam(id), payload, isDraft)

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
    const posts = await loadPostsIndex({ categorySlug: category, payload, settings, tagSlug: tag })
    const { home: Home } = theme.templates
    return (
      <>
        <PreviewTools isDraft={isDraft} />
        <Home
          blocks={blocks}
          heading={{ href: path, text: page.title }}
          isDraft={isDraft}
          posts={posts}
          settings={settings}
        />
      </>
    )
  }

  return (
    <>
      <PreviewTools isDraft={isDraft} visualEditing />
      {renderPageTemplate(theme, page.template, {
        blocks,
        hero: heroImage(page.hero),
        isDraft,
        page,
      })}
    </>
  )
}
