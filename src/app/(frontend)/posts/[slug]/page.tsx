import { convertLexicalToPlaintext } from '@payloadcms/richtext-lexical/plaintext'
import { payloadEditable, VisualEditing } from '@payload-inline-visual-editor/react'
import type { Metadata } from 'next'
import { draftMode } from 'next/headers'
import { notFound } from 'next/navigation'
import { getPayload, type Payload } from 'payload'
import React from 'react'

import config from '@/payload.config'
import type { Media, Post } from '@/payload-types'
import { ArticleBody } from '../ArticleBody'
import { RenderLayout } from '../blocks/RenderLayout'
import { RefreshRouteOnSave } from '../RefreshRouteOnSave'
import { siteConfig } from '@/site.config'
import { authorName } from '@/utilities/authorName'

function categoryName(category: Post['category']): string | null {
  if (!category || typeof category === 'number') return null
  return category.name
}

function mediaImage(media: number | Media | null | undefined): { alt: string; url: string } | null {
  if (!media || typeof media === 'number' || !media.url) return null
  return { alt: media.alt, url: media.url }
}

function formatDate(value: string | null | undefined): string | null {
  if (!value) return null

  return new Date(value).toLocaleDateString(siteConfig.locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

function readingTime(post: Post): string | null {
  const parts: string[] = []
  const layout = post.layout ?? []

  if (layout.length) {
    for (const block of layout) {
      if (block.blockType === 'text' && block.content) {
        parts.push(convertLexicalToPlaintext({ data: block.content }))
      }
    }
  } else if (post.content) {
    parts.push(convertLexicalToPlaintext({ data: post.content }))
  }

  const words = parts.join(' ').trim().split(/\s+/).filter(Boolean).length
  if (!words) return null

  return `${Math.max(1, Math.round(words / 200))} min`
}

function serverURL(): string {
  return process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000'
}

type Args = {
  params: Promise<{
    slug: string
  }>
  searchParams: Promise<{
    id?: string | string[]
  }>
}

function firstSearchParam(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value
  if (!raw || !/^\d+$/.test(raw)) return null
  return raw
}

async function findPost(slug: string, payload: Payload, isDraft: boolean): Promise<Post | undefined> {
  const posts = await payload.find({
    collection: 'posts',
    depth: 1,
    draft: isDraft,
    limit: 1,
    where: isDraft
      ? {
          slug: {
            equals: slug,
          },
        }
      : {
          and: [
            {
              slug: {
                equals: slug,
              },
            },
            {
              _status: {
                equals: 'published',
              },
            },
          ],
        },
  })

  return posts.docs[0]
}

async function findDraftById(id: string, payload: Payload): Promise<Post | undefined> {
  const posts = await payload.find({
    collection: 'posts',
    depth: 1,
    draft: true,
    limit: 1,
    where: {
      id: {
        equals: Number(id),
      },
    },
  })

  return posts.docs[0]
}

async function resolvePost(
  slug: string,
  id: string | null,
  payload: Payload,
  isDraft: boolean,
): Promise<Post | undefined> {
  const bySlug = await findPost(slug, payload, isDraft)
  if (bySlug || !isDraft || !id) return bySlug
  return findDraftById(id, payload)
}

export async function generateMetadata({ params, searchParams }: Args): Promise<Metadata> {
  const { slug } = await params
  const { id } = await searchParams
  const { isEnabled: isDraft } = await draftMode()
  const payloadConfig = await config
  const payload = await getPayload({ config: payloadConfig })
  const post = await resolvePost(slug, firstSearchParam(id), payload, isDraft)

  if (!post) {
    return { title: siteConfig.name }
  }

  const title = post.meta?.title || post.title
  const description = post.meta?.description || post.excerpt || undefined
  const image = mediaImage(post.meta?.image)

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

export default async function PostPage({ params, searchParams }: Args) {
  const { slug } = await params
  const { id } = await searchParams
  const { isEnabled: isDraft } = await draftMode()
  const payloadConfig = await config
  const payload = await getPayload({ config: payloadConfig })
  const post = await resolvePost(slug, firstSearchParam(id), payload, isDraft)

  if (!post) {
    if (!isDraft) notFound()

    return (
      <article className="article">
        <RefreshRouteOnSave />
        <VisualEditing draft={isDraft} serverURL={serverURL()} />
        <h1>Draft preview</h1>
        <p className="dek">Start typing a title to see your post here.</p>
      </article>
    )
  }

  const date = formatDate(post.publishedAt)
  const minutes = readingTime(post)
  const category = categoryName(post.category)
  const hero = mediaImage(post.hero)
  const layout = post.layout ?? []

  return (
    <article className="article" {...payloadEditable.scope({ collection: 'posts', id: post.id })}>
      {isDraft ? <RefreshRouteOnSave /> : null}
      <VisualEditing draft={isDraft} serverURL={serverURL()} />
      <h1 {...payloadEditable('title')}>{post.title}</h1>
      <p className="meta-line">
        {date ? <time dateTime={post.publishedAt ?? undefined}>{date}</time> : <span>Unpublished</span>}
        {category ? <span className="kicker">{category}</span> : null}
        <span {...payloadEditable('author')}>{authorName(post.author) || siteConfig.name}</span>
        <span>{minutes || '1 min'}</span>
      </p>
      {post.excerpt ? (
        <p className="dek" {...payloadEditable('excerpt')}>
          {post.excerpt}
        </p>
      ) : isDraft ? (
        <p className="dek" {...payloadEditable('excerpt')}>
          Standfirst
        </p>
      ) : null}
      {layout.length ? (
        <RenderLayout layout={layout} />
      ) : post.content ? (
        <div {...payloadEditable('content')}>
          <ArticleBody data={post.content} />
        </div>
      ) : isDraft ? (
        <div {...payloadEditable.container('layout')}>
          <p className="dek">Body</p>
        </div>
      ) : null}
      {hero ? (
        <img alt={hero.alt} className="hero" src={hero.url} {...payloadEditable('hero')} />
      ) : isDraft ? (
        <p className="hero-empty" {...payloadEditable('hero')}>
          Hero image
        </p>
      ) : null}
    </article>
  )
}
