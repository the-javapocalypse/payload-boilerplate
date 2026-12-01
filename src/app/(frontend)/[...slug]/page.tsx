import type { Metadata } from 'next'
import { draftMode } from 'next/headers'
import { notFound } from 'next/navigation'
import { getPayload } from 'payload'
import React from 'react'

import config from '@/payload.config'
import type { Media, Page } from '@/payload-types'
import { siteConfig } from '@/site.config'
import { pageIdOf, pathFromSegments } from '@/utilities/pages'

import { EmptyPageDraft, PageView } from '../PageView'
import { firstSearchParam, resolvePage } from '../pageLookup'
import { PostsIndex } from '../PostsIndex'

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
  const payload = await getPayload({ config: await config })
  const path = pathFromSegments(slug)
  const page: Page | undefined = await resolvePage(path, firstSearchParam(id), payload, isDraft)

  if (!page) {
    if (!isDraft) notFound()
    return <EmptyPageDraft />
  }

  // When Reading settings show a static homepage, the "posts page" lists the latest posts.
  const settings = await payload.findGlobal({ slug: 'site-settings' })
  if (
    settings.homepageDisplays === 'staticPage' &&
    pageIdOf(settings.postsPage) !== null &&
    pageIdOf(settings.postsPage) === page.id
  ) {
    return (
      <PostsIndex
        categorySlug={category}
        heading={{ href: path, text: page.title }}
        isDraft={isDraft}
        payload={payload}
        settings={settings}
        tagSlug={tag}
      />
    )
  }

  return <PageView isDraft={isDraft} page={page} />
}
