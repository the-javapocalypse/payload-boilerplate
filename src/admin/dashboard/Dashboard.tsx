import { Gutter } from '@payloadcms/ui'
import type { AdminViewServerProps, Where } from 'payload'
import React from 'react'

import { getAnalyticsService } from '@/analytics/server'

import { AnalyticsDashboardCard } from '../analytics/DashboardCard'
import { requireAdminUser } from '../requireUser'
import { createQuickDraft } from './actions'

const ADMIN = '/admin'
const PENDING_HREF = `${ADMIN}/collections/comments?where[status][equals]=pending`

function edit(collection: string, id: number | string): string {
  return `${ADMIN}/collections/${collection}/${id}`
}

function when(value: string | null | undefined): string {
  if (!value) return ''
  return new Date(value).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' })
}

function excerpt(text: string, max = 80): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean
}

/** WordPress-style dashboard: At a Glance, Quick Draft, Recent drafts, Activity. Server-rendered, access-aware. */
export async function Dashboard(props: AdminViewServerProps) {
  const user = requireAdminUser(props, '/admin')
  const { payload } = props.initPageResult.req
  const searchParams = (await props.searchParams) ?? {}
  const saved = searchParams.quickDraft
  const savedId = typeof saved === 'string' && saved !== 'empty' ? saved : null

  const access = { overrideAccess: false as const, user }
  const count = async (collection: 'comments' | 'pages' | 'posts', where: Where) => {
    try {
      return (await payload.count({ collection, where, ...access })).totalDocs
    } catch {
      return 0
    }
  }

  const [posts, pages, approved, pending, drafts, recent, comments] = await Promise.all([
    count('posts', { _status: { equals: 'published' } }),
    count('pages', { _status: { equals: 'published' } }),
    count('comments', { status: { equals: 'approved' } }),
    count('comments', { status: { equals: 'pending' } }),
    payload.find({
      collection: 'posts',
      depth: 0,
      limit: 5,
      select: { title: true, updatedAt: true },
      sort: '-updatedAt',
      where: { and: [{ _status: { equals: 'draft' } }, { author: { equals: user.id } }] },
      ...access,
    }),
    payload.find({
      collection: 'posts',
      depth: 0,
      limit: 5,
      select: { publishedAt: true, title: true },
      sort: '-publishedAt',
      where: { _status: { equals: 'published' } },
      ...access,
    }),
    payload
      .find({
        collection: 'comments',
        depth: 1,
        limit: 5,
        select: { authorName: true, body: true, createdAt: true, post: true, status: true },
        sort: '-createdAt',
        ...access,
      })
      .catch(() => ({ docs: [] })),
  ])

  const glance: { href: string; label: string; n: number }[] = [
    { href: `${ADMIN}/collections/posts`, label: posts === 1 ? 'Post' : 'Posts', n: posts },
    { href: `${ADMIN}/collections/pages`, label: pages === 1 ? 'Page' : 'Pages', n: pages },
    { href: `${ADMIN}/collections/comments`, label: approved === 1 ? 'Approved comment' : 'Approved comments', n: approved },
    { href: PENDING_HREF, label: 'Pending comments', n: pending },
  ]

  return (
    <Gutter className="ooo-dash">
      <h1 className="ooo-dash__title">Dashboard</h1>
      {saved === 'empty' ? <p className="ooo-dash__notice ooo-dash__notice--warn">Add a title or some text first.</p> : null}
      {savedId ? (
        <p className="ooo-dash__notice" data-testid="quick-draft-saved">
          Draft saved. <a href={edit('posts', savedId)}>Keep writing</a>
        </p>
      ) : null}

      <div className="ooo-dash__grid">
        <section className="ooo-dash__card" data-testid="at-a-glance">
          <h2>At a Glance</h2>
          <ul className="ooo-dash__glance">
            {glance.map((item) => (
              <li key={item.label}>
                <a data-testid={`glance-${item.label.toLowerCase().replace(/\s+/g, '-')}`} href={item.href}>
                  <strong>{item.n}</strong> {item.label}
                </a>
              </li>
            ))}
          </ul>
        </section>

        <AnalyticsDashboardCard service={getAnalyticsService()} user={user} />

        <section className="ooo-dash__card" data-testid="quick-draft">
          <h2>Quick Draft</h2>
          <form action={createQuickDraft} className="ooo-dash__form">
            <label htmlFor="qd-title">Title</label>
            <input id="qd-title" maxLength={200} name="title" type="text" />
            <label htmlFor="qd-body">Content</label>
            <textarea id="qd-body" name="body" placeholder="What’s on your mind?" rows={4} />
            <button className="btn btn--style-primary btn--size-medium" type="submit">
              Save draft
            </button>
          </form>
        </section>

        <section className="ooo-dash__card" data-testid="recent-drafts">
          <h2>Your recent drafts</h2>
          {drafts.docs.length === 0 ? (
            <p className="ooo-dash__empty">No drafts yet.</p>
          ) : (
            <ul className="ooo-dash__list">
              {drafts.docs.map((doc) => (
                <li key={doc.id}>
                  <a href={edit('posts', doc.id)}>{doc.title || 'Untitled'}</a>
                  <span>{when(doc.updatedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="ooo-dash__card" data-testid="activity">
          <h2>Activity</h2>
          <h3>Recently published</h3>
          {recent.docs.length === 0 ? (
            <p className="ooo-dash__empty">Nothing published yet.</p>
          ) : (
            <ul className="ooo-dash__list">
              {recent.docs.map((doc) => (
                <li key={doc.id}>
                  <a href={edit('posts', doc.id)}>{doc.title || 'Untitled'}</a>
                  <span>{when(doc.publishedAt)}</span>
                </li>
              ))}
            </ul>
          )}
          <h3>Latest comments</h3>
          {comments.docs.length === 0 ? (
            <p className="ooo-dash__empty">No comments yet.</p>
          ) : (
            <ul className="ooo-dash__list">
              {comments.docs.map((doc) => {
                const post = typeof doc.post === 'object' && doc.post ? doc.post : null
                return (
                  <li key={doc.id}>
                    <a href={edit('comments', doc.id)}>
                      {doc.authorName}: {excerpt(doc.body)}
                    </a>
                    <span>
                      {post ? `on ${post.title} · ` : ''}
                      {doc.status}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </Gutter>
  )
}
