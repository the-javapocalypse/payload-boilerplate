import Link from 'next/link'
import React from 'react'

import type { HomeTemplateProps } from '../../contract'
import { Pagination } from '../../base/Pagination'
import { Card, Lead, StripCard } from '../Card'

const STRIP = 6

/** Full-bleed lead, a portrait filmstrip, then a row of short cards. */
export function Home({ heading, pagination, posts }: HomeTemplateProps) {
  const [lead, ...rest] = posts
  const strip = rest.slice(0, STRIP)
  const more = rest.slice(STRIP)

  return (
    <div className="index ooo-home">
      <h1 className="index-title">
        <Link href={heading.href}>{heading.text}</Link>
      </h1>
      {lead ? <Lead post={lead} /> : null}
      {strip.length ? (
        <section
          aria-label="More stories"
          className={lead ? 'ooo-strip ooo-strip--overlap' : 'ooo-strip'}
        >
          {strip.map((post) => (
            <StripCard key={post.id} post={post} />
          ))}
        </section>
      ) : null}
      {more.length ? (
        <section aria-label="Further stories" className="ooo-grid">
          {more.map((post) => (
            <Card key={post.id} post={post} />
          ))}
        </section>
      ) : null}
      <Pagination pagination={pagination} />
    </div>
  )
}
