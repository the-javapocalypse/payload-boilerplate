import { getPayload } from 'payload'
import React from 'react'

import { loadLatestPosts } from '@/frontend/data/posts'
import config from '@/payload.config'
import type { Post } from '@/payload-types'
import type { BlockProps } from '@/themes/contract'

export type LatestPostsBlockData = BlockProps<'latestPosts'>['block']

/**
 * Core data loader for the "Latest posts" block. Themes render the posts through the `children`
 * render function, so the query (visibility rules included) stays in core:
 *
 *   <LatestPostsQuery block={block}>{(posts) => <MyGrid posts={posts} />}</LatestPostsQuery>
 */
export async function LatestPostsQuery({
  block,
  children,
}: {
  block: LatestPostsBlockData
  children: (posts: Post[]) => React.ReactNode
}) {
  const payload = await getPayload({ config })
  const posts = await loadLatestPosts({ category: block.category, limit: block.limit, payload })
  return <>{children(posts)}</>
}
