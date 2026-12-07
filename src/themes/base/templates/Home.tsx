import Link from 'next/link'
import React from 'react'

import type { HomeTemplateProps } from '../../contract'
import { Pagination } from '../Pagination'
import { PostList } from '../PostList'

/** The list of latest posts. The visually hidden `h1.index-title` is the page heading. */
export function Home({ heading, pagination, posts, settings }: HomeTemplateProps) {
  return (
    <div className="index">
      <h1 className="index-title">
        <Link href={heading.href}>{heading.text}</Link>
      </h1>
      <PostList posts={posts} settings={settings} />
      <Pagination pagination={pagination} />
    </div>
  )
}
