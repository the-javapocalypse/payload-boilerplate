import Link from 'next/link'
import React from 'react'

import type { HomeTemplateProps } from '../../contract'
import { Pagination } from '../../base/Pagination'
import { Card } from '../Card'

/** Lead story (the first post, sticky ones come first) over a grid of cards. */
export function Home({ heading, pagination, posts, settings }: HomeTemplateProps) {
  const [lead, ...rest] = posts

  return (
    <div className="index mag-home">
      <h1 className="index-title">
        <Link href={heading.href}>{heading.text}</Link>
      </h1>
      {lead ? <Card lead post={lead} settings={settings} /> : null}
      {rest.length ? (
        <section aria-label="More stories" className="mag-grid">
          {rest.map((post) => (
            <Card key={post.id} post={post} settings={settings} />
          ))}
        </section>
      ) : null}
      <Pagination pagination={pagination} />
    </div>
  )
}
