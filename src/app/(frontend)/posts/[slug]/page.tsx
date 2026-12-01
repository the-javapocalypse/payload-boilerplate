import { convertLexicalToPlaintext } from '@payloadcms/richtext-lexical/plaintext'
import { payloadEditable, VisualEditing } from '@payload-inline-visual-editor/react'
import type { Metadata } from 'next'
import { cookies, draftMode, headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { getPayload, type Payload } from 'payload'
import React from 'react'

import config from '@/payload.config'
import type { Post } from '@/payload-types'
import { ArticleBody } from '../ArticleBody'
import { RenderLayout } from '../blocks/RenderLayout'
import { RefreshRouteOnSave } from '../RefreshRouteOnSave'
import { siteConfig } from '@/site.config'
import { authorName } from '@/utilities/authorName'
import { formatDate } from '@/utilities/formatDate'
import { mediaImage } from '@/utilities/mediaSize'
import { postUnlockCookieName, verifyPostUnlock } from '@/utilities/postPassword'
import { termNames } from '@/utilities/taxonomy'

import { unlockPost } from './actions'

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
    locked?: string | string[]
  }>
}

function firstSearchParam(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value
  if (!raw || !/^\d+$/.test(raw)) return null
  return raw
}

async function findPost(
  slug: string,
  payload: Payload,
  isDraft: boolean,
  canSeePrivate: boolean,
): Promise<Post | undefined> {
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
            ...(canSeePrivate ? [] : [{ visibility: { not_equals: 'private' as const } }]),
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
  canSeePrivate: boolean,
): Promise<Post | undefined> {
  const bySlug = await findPost(slug, payload, isDraft, canSeePrivate)
  if (bySlug || !isDraft || !id) return bySlug
  return findDraftById(id, payload)
}

/** True when the request carries a valid Payload login (any role). */
async function isLoggedIn(payload: Payload): Promise<boolean> {
  const { user } = await payload.auth({ headers: await headers() })
  return Boolean(user)
}

export async function generateMetadata({ params, searchParams }: Args): Promise<Metadata> {
  const { slug } = await params
  const { id } = await searchParams
  const { isEnabled: isDraft } = await draftMode()
  const payloadConfig = await config
  const payload = await getPayload({ config: payloadConfig })
  const loggedIn = await isLoggedIn(payload)
  const post = await resolvePost(slug, firstSearchParam(id), payload, isDraft, loggedIn)

  if (!post) {
    return { title: siteConfig.name }
  }

  const title = post.meta?.title || post.title
  const gated = post.visibility === 'password' && !isDraft && !loggedIn
  const description = gated ? undefined : post.meta?.description || post.excerpt || undefined
  const image = mediaImage(post.meta?.image, 'og')

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: image && !gated ? [{ url: image.url, alt: image.alt }] : undefined,
    },
  }
}

export default async function PostPage({ params, searchParams }: Args) {
  const { slug } = await params
  const { id, locked } = await searchParams
  const { isEnabled: isDraft } = await draftMode()
  const payloadConfig = await config
  const payload = await getPayload({ config: payloadConfig })
  const loggedIn = await isLoggedIn(payload)
  const post = await resolvePost(slug, firstSearchParam(id), payload, isDraft, loggedIn)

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

  if (post.visibility === 'password' && !isDraft && !loggedIn) {
    const cookie = (await cookies()).get(postUnlockCookieName(post.id))?.value
    if (!verifyPostUnlock(post.id, post.password ?? '', cookie)) {
      return (
        <article className="article post-locked">
          <h1>Protected: {post.title}</h1>
          <p className="dek">This post is password protected. Enter the password to read it.</p>
          <form action={unlockPost.bind(null, post.id, post.slug)} className="post-password-form">
            <label>
              Password
              <input autoComplete="off" name="password" required type="password" />
            </label>
            <button type="submit">Unlock</button>
            {locked ? (
              <p className="post-password-error" role="alert">
                That password is not correct.
              </p>
            ) : null}
          </form>
        </article>
      )
    }
  }

  const settings = await payload.findGlobal({ slug: 'site-settings' })
  const date = formatDate(post.publishedAt, settings)
  const minutes = readingTime(post)
  const category = termNames(post.categories)
  const hero = mediaImage(post.hero, 'large')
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
        <img
          alt={hero.alt}
          className="hero"
          height={hero.height}
          src={hero.url}
          width={hero.width}
          {...payloadEditable('hero')}
        />
      ) : isDraft ? (
        <p className="hero-empty" {...payloadEditable('hero')}>
          Hero image
        </p>
      ) : null}
    </article>
  )
}
