import type { Metadata } from 'next'
import { cookies, draftMode } from 'next/headers'
import { notFound } from 'next/navigation'
import { getPayload } from 'payload'
import React from 'react'

import { AdsAround, adsProp, resolvePageAds, withAdsBody } from '@/ads/resolve'
import { articleMeta } from '@/analytics/article'
import { TrackArticle } from '@/analytics/client/TrackArticle'
import { trackerConfig } from '@/analytics/config'
import { submitCommentAction } from '@/frontend/comments/actions'
import { loadChrome } from '@/frontend/data/chrome'
import { loadComments, type CommentThread } from '@/frontend/data/comments'
import { getCurrentUser } from '@/frontend/data/currentUser'
import { firstSearchParam } from '@/frontend/data/pages'
import { isLoggedIn, loadAdjacentPosts, readingTime, resolvePost } from '@/frontend/data/posts'
import { PreviewTools } from '@/frontend/PreviewTools'
import config from '@/payload.config'
import { siteConfig } from '@/site.config'
import { getActiveTheme } from '@/themes/resolve'
import { authorName } from '@/utilities/authorName'
import { formatDate } from '@/utilities/formatDate'
import { mediaImage } from '@/utilities/mediaSize'
import { postUnlockCookieName, verifyPostUnlock } from '@/utilities/postPassword'
import { termNames } from '@/utilities/taxonomy'

import { unlockPost } from './actions'

type Args = {
  params: Promise<{
    slug: string
  }>
  searchParams: Promise<{
    id?: string | string[]
    locked?: string | string[]
    replyTo?: string | string[]
  }>
}

function findThread(threads: CommentThread[], id: string | null): CommentThread | null {
  for (const thread of threads) {
    if (thread.id === id) return thread
    const nested = findThread(thread.children, id)
    if (nested) return nested
  }
  return null
}

export async function generateMetadata({ params, searchParams }: Args): Promise<Metadata> {
  const { slug } = await params
  const { id } = await searchParams
  const { isEnabled: isDraft } = await draftMode()
  const payloadConfig = await config
  const payload = await getPayload({ config: payloadConfig })
  const loggedIn = await isLoggedIn()
  const post = await resolvePost(slug, firstSearchParam(id), payload, isDraft, loggedIn)

  if (!post) {
    return { title: siteConfig.name }
  }

  const title = post.meta?.title || post.title
  const gated = post.visibility === 'password' && !isDraft && !loggedIn
  const description = gated ? undefined : post.meta?.description || post.excerpt || undefined
  const image = mediaImage(post.meta?.image, 'og')

  // Imported posts can point search engines at the original article (feed setting "canonical").
  const source = post.feedSource
  const canonical = source?.canonical && source.sourceUrl && /^https?:\/\//i.test(source.sourceUrl) ? source.sourceUrl : undefined

  return {
    title,
    description,
    alternates: canonical ? { canonical } : undefined,
    openGraph: {
      title,
      description,
      images: image && !gated ? [{ url: image.url, alt: image.alt }] : undefined,
    },
  }
}

export default async function PostPage({ params, searchParams }: Args) {
  const { slug } = await params
  const { id, locked, replyTo } = await searchParams
  const { isEnabled: isDraft } = await draftMode()
  const payloadConfig = await config
  const payload = await getPayload({ config: payloadConfig })
  const loggedIn = await isLoggedIn()
  const post = await resolvePost(slug, firstSearchParam(id), payload, isDraft, loggedIn)
  const theme = await getActiveTheme()
  const { blocks } = theme
  const { single: Single } = theme.templates
  const { settings } = await loadChrome()

  const empty = {
    author: '',
    blocks,
    categories: '',
    date: null,
    hero: null,
    isDraft,
    readingTime: null,
    settings,
  }

  if (!post) {
    if (!isDraft) notFound()

    return (
      <>
        <PreviewTools isDraft visualEditing />
        <Single {...empty} post={null} />
      </>
    )
  }

  if (post.visibility === 'password' && !isDraft && !loggedIn) {
    const cookie = (await cookies()).get(postUnlockCookieName(post.id))?.value
    if (!verifyPostUnlock(post.id, post.password ?? '', cookie)) {
      return (
        <Single
          {...empty}
          locked={{ action: unlockPost.bind(null, post.id, post.slug), failed: Boolean(locked) }}
          post={post}
        />
      )
    }
  }

  let commentsSlot: React.ReactNode = null
  if (!isDraft && theme.definition.supports.comments) {
    const data = await loadComments({ payload, post, settings })
    if (data && (data.open || data.count > 0)) {
      const { comments: Comments } = theme.templates
      const user = await getCurrentUser()
      const parent = findThread(data.threads, firstSearchParam(replyTo))
      const postPath = `/posts/${encodeURIComponent(post.slug)}`
      commentsSlot = (
        <Comments
          closedMessage={data.closedMessage}
          count={data.count}
          form={{
            action: submitCommentAction,
            loggedInAs: user ? user.displayName || user.email.split('@')[0] : null,
            parentId: parent?.id ?? null,
            parentName: parent?.authorName ?? null,
            postId: post.id,
            requireNameEmail: data.settings.requireNameEmail,
            token: data.token,
          }}
          formatDate={(iso) => formatDate(iso, settings) ?? ''}
          open={data.open}
          postPath={postPath}
          postTitle={post.title}
          settings={data.settings}
          threads={data.threads}
        />
      )
    }
  }

  const adjacent = isDraft ? undefined : await loadAdjacentPosts({ canSeePrivate: loggedIn, payload, post })
  const author = authorName(post.author) || siteConfig.name
  const minutes = readingTime(post)
  // Core analytics for anonymous readers (the layout mounts the tracker itself); never in draft/preview.
  const track = !isDraft && !loggedIn && trackerConfig() !== null
  const ads = await resolvePageAds({
    categories: post.categories as never,
    doc: post,
    overrides: post.adOverrides,
    pageType: 'post',
    path: `/posts/${encodeURIComponent(post.slug)}`,
  })

  return (
    <>
      <PreviewTools isDraft={isDraft} visualEditing />
      {track ? <TrackArticle article={articleMeta(post, { author, readingTime: minutes })} /> : null}
      <AdsAround ads={ads}>
        <Single
          {...adsProp(ads)}
          adjacent={adjacent}
          commentsSlot={commentsSlot}
          author={author}
          blocks={blocks}
          categories={termNames(post.categories)}
          date={formatDate(post.publishedAt, settings)}
          hero={mediaImage(post.hero, 'large')}
          isDraft={isDraft}
          post={withAdsBody(post, ads, { inread: true, isDraft })}
          readingTime={minutes}
          settings={settings}
        />
      </AdsAround>
    </>
  )
}
