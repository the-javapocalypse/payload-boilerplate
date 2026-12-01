import Link from 'next/link'
import { draftMode } from 'next/headers'
import { getPayload } from 'payload'
import React from 'react'

import config from '@/payload.config'
import { RefreshRouteOnSave } from './posts/RefreshRouteOnSave'
import { siteConfig } from '@/site.config'
import { termNames } from '@/utilities/taxonomy'

function formatDate(value: string | null | undefined): string | null {
  if (!value) return null

  return new Date(value).toLocaleDateString(siteConfig.locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; tag?: string }>
}) {
  const { isEnabled: isDraft } = await draftMode()
  const { category: categorySlug, tag: tagSlug } = await searchParams
  const payloadConfig = await config
  const payload = await getPayload({ config: payloadConfig })
  const matchedCategory = categorySlug
    ? (
        await payload.find({
          collection: 'categories',
          limit: 1,
          where: {
            slug: {
              equals: categorySlug,
            },
          },
        })
      ).docs[0]
    : null
  const matchedTag = tagSlug
    ? (
        await payload.find({
          collection: 'tags',
          limit: 1,
          where: {
            slug: {
              equals: tagSlug,
            },
          },
        })
      ).docs[0]
    : null
  const settings = await payload.findGlobal({
    slug: 'site-settings',
  })
  const siteTitle =
    typeof settings.siteTitle === 'string' && settings.siteTitle.trim()
      ? settings.siteTitle
      : siteConfig.name
  const posts = await payload.find({
    collection: 'posts',
    depth: 1,
    limit: 20,
    sort: '-publishedAt',
    where: {
      and: [
        { _status: { equals: 'published' } },
        ...(matchedCategory ? [{ categories: { equals: matchedCategory.id } }] : []),
        ...(matchedTag ? [{ tags: { equals: matchedTag.id } }] : []),
      ],
    },
  })

  return (
    <div className="index">
      {isDraft ? <RefreshRouteOnSave /> : null}
      <h1 className="index-title">
        <Link href="/">{siteTitle}</Link>
      </h1>
      <section className="index-list">
        {posts.docs.map((post) => {
          const date = formatDate(post.publishedAt)
          const category = termNames(post.categories)

          return (
            <a className="index-item" href={`/posts/${post.slug}`} key={post.id}>
              <h2>{post.title}</h2>
              <p className="index-byline">
                {date ? <time dateTime={post.publishedAt ?? undefined}>{date}</time> : null}
                {date && category ? <span aria-hidden="true"> · </span> : null}
                {category ? <span className="kicker">{category}</span> : null}
              </p>
              {post.excerpt ? <p>{post.excerpt}</p> : null}
            </a>
          )
        })}
      </section>
    </div>
  )
}
