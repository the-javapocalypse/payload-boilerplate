import '../helpers/nextMocks'

import React from 'react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/frontend/comments/CommentForm', () => ({
  CommentForm: (p: { parentName: string | null; postId: string }) => (
    <form data-testid="comment-form" data-parent={p.parentName ?? ''} data-post={p.postId} />
  ),
}))

import { baseBlocks } from '@/themes/base/blocks'
import { Archive } from '@/themes/base/templates/Archive'
import { Comments } from '@/themes/base/templates/Comments'
import { Home } from '@/themes/base/templates/Home'
import { NotFound } from '@/themes/base/templates/NotFound'
import { DefaultPage, FullWidthPage, LandingPage, makePageTemplate } from '@/themes/base/templates/Page'
import { Search } from '@/themes/base/templates/Search'
import { Single } from '@/themes/base/templates/Single'
import { PostList } from '@/themes/base/PostList'
import type { CommentsTemplateProps } from '@/themes/contract'
import base from '@/themes/base/theme'
import manifest from '@/themes/base/manifest'

import { lexical, paragraph, post, settings, text } from '../helpers/base'
import { parseHtml, renderHtml } from '../helpers/render'

const d = (node: React.ReactNode) => parseHtml(renderHtml(node))

describe('PostList', () => {
  it('shows the default and custom empty message', () => {
    expect(d(<PostList posts={[]} settings={settings} />).querySelector('p.archive-empty')?.textContent).toBe('No posts yet.')
    expect(d(<PostList empty="Nada" posts={[]} settings={settings} />).querySelector('p')?.textContent).toBe('Nada')
  })

  it('renders cards with date, category and excerpt', () => {
    const doc = d(
      <PostList
        posts={[post({ categories: [{ id: 1, name: 'News' }, 7], excerpt: 'Ex', title: 'A' })]}
        settings={settings}
      />,
    )
    const card = doc.querySelector('a.index-item')!
    expect(card.hasAttribute('data-card')).toBe(true)
    expect(card.getAttribute('href')).toBe('/posts/hello')
    expect(card.querySelector('h2')?.textContent).toBe('A')
    expect(card.querySelector('time')?.textContent).toBe('2026-03-05')
    expect(card.querySelector('time')?.getAttribute('datetime')).toBe('2026-03-05T12:00:00.000Z')
    expect(card.querySelector('.kicker')?.textContent).toBe('News')
    expect(card.querySelector('.index-byline [aria-hidden]')).not.toBeNull()
    expect(card.querySelector('.index-byline')?.nextElementSibling?.textContent).toBe('Ex')
  })

  it('omits date, category and the separator when missing', () => {
    const doc = d(<PostList posts={[post({ publishedAt: null })]} settings={settings} />)
    expect(doc.querySelector('time')).toBeNull()
    expect(doc.querySelector('.kicker')).toBeNull()
    expect(doc.querySelector('.index-byline [aria-hidden]')).toBeNull()
    expect(doc.querySelector('a > p:not(.index-byline)')).toBeNull()
  })

  it('hides the excerpt and prefixes the title of a password-protected post', () => {
    const doc = d(<PostList posts={[post({ excerpt: 'Secret', visibility: 'password' })]} settings={settings} />)
    expect(doc.querySelector('h2')?.textContent).toBe('Protected: Hello')
    expect(doc.body.textContent).not.toContain('Secret')
  })
})

describe('Home', () => {
  it('renders the heading link, the list and the pagination', () => {
    const doc = d(
      <Home
        blocks={baseBlocks}
        heading={{ href: '/blog', text: 'Latest' }}
        isDraft={false}
        pagination={{ next: '/page/2', pages: [{ current: true, href: '/', kind: 'page', n: 1 }], prev: null, totalPages: 2 } as never}
        posts={[post()]}
        settings={settings}
      />,
    )
    expect(doc.querySelector('h1.index-title a')?.getAttribute('href')).toBe('/blog')
    expect(doc.querySelectorAll('a.index-item')).toHaveLength(1)
    expect(doc.querySelector('nav.pagination')).not.toBeNull()
  })
})

describe('Archive', () => {
  const base_ = { blocks: baseBlocks, isDraft: false, label: 'Category', pagination: null, posts: [], settings, title: 'News' }

  it('renders label, title and empty state with the kind class', () => {
    const doc = d(<Archive {...base_} kind="category" />)
    expect(doc.querySelector('.archive.archive-category')).not.toBeNull()
    expect(doc.querySelector('.archive-label')?.textContent).toBe('Category')
    expect(doc.querySelector('h1.archive-title')?.textContent).toBe('News')
    expect(doc.querySelector('.archive-empty')?.textContent).toBe('No posts found here yet.')
    expect(doc.querySelector('.archive-description')).toBeNull()
    expect(doc.querySelector('.archive-avatar')).toBeNull()
    expect(doc.querySelector('nav.pagination')).toBeNull()
  })

  it('renders description, author avatar and posts', () => {
    const doc = d(
      <Archive
        {...base_}
        author={{ avatar: { alt: '', height: 4, url: '/a.png', width: 5 }, name: 'Ann' } as never}
        description="About"
        kind="author"
        posts={[post()]}
      />,
    )
    expect(doc.querySelector('.archive-description')?.textContent).toBe('About')
    const img = doc.querySelector('img.archive-avatar')!
    expect(img.getAttribute('src')).toBe('/a.png')
    expect(img.getAttribute('alt')).toBe('')
    expect(doc.querySelectorAll('a.index-item')).toHaveLength(1)
  })

  it('renders an author without avatar', () => {
    expect(d(<Archive {...base_} author={{ avatar: null, name: 'Bo' } as never} kind="author" />).querySelector('img')).toBeNull()
  })

  it('uses the avatar alt text when given', () => {
    const doc = d(<Archive {...base_} author={{ avatar: { alt: 'Me', url: '/a.png' }, name: 'A' } as never} kind="author" />)
    expect(doc.querySelector('img')?.getAttribute('alt')).toBe('Me')
  })
})

describe('Search', () => {
  const props = { blocks: baseBlocks, isDraft: false, pagination: null, query: '', results: [], settings, totalResults: 0 }
  const result = (over: Record<string, unknown>) => ({ date: '2026-03-05T00:00:00.000Z', excerpt: null, href: '/posts/x', id: 'p1', protected: false, title: 'X', type: 'post', ...over })

  it('shows just the form for an empty query', () => {
    const doc = d(<Search {...props} />)
    expect(doc.querySelector('h1')?.textContent).toBe('Search')
    expect(doc.querySelector('form.search-form-page input')?.id).toBe('search-page-input')
    expect(doc.querySelector('.index-list')).toBeNull()
    expect(doc.querySelector('.archive-description')).toBeNull()
  })

  it('shows the empty-results message', () => {
    const doc = d(<Search {...props} query="zzz" />)
    expect(doc.querySelector('h1')?.textContent).toBe('Search results for “zzz”')
    expect(doc.querySelector('.archive-description')?.textContent).toBe('0 results')
    expect(doc.querySelector('.index-list .dek')?.textContent).toContain('Nothing matched')
    expect(doc.querySelector('input[name="q"]')?.getAttribute('value')).toBe('zzz')
  })

  it('lists posts, pages and protected results', () => {
    const doc = d(
      <Search
        {...props}
        query="x"
        results={[
          result({ excerpt: 'Ex' }),
          result({ id: 'pg', title: 'About', type: 'page' }),
          result({ id: 'pr', protected: true, title: 'Hidden' }),
          result({ date: null, id: 'nd' }),
        ] as never}
        totalResults={1}
      />,
    )
    expect(doc.querySelector('.archive-description')?.textContent).toBe('1 result')
    const items = [...doc.querySelectorAll('a.index-item')]
    expect(items).toHaveLength(4)
    expect(items[0].querySelector('time')?.textContent).toBe('2026-03-05')
    expect(items[0].querySelector('p:not(.index-byline)')?.textContent).toBe('Ex')
    expect(items[1].querySelector('.kicker')?.textContent).toBe('Page')
    expect(items[1].querySelector('time')).toBeNull()
    expect(items[2].querySelector('h2')?.textContent).toBe('Protected: Hidden')
    expect(items[3].querySelector('time')).toBeNull()
  })

  it('pluralises the count', () => {
    expect(d(<Search {...props} query="x" totalResults={5} />).querySelector('.archive-description')?.textContent).toBe('5 results')
  })
})

describe('NotFound', () => {
  it('mirrors the Next 404 body', () => {
    const doc = d(<NotFound />)
    expect(doc.querySelector('h1.next-error-h1')?.textContent).toBe('404')
    expect(doc.querySelector('h2')?.textContent).toBe('This page could not be found.')
    expect(doc.querySelector('style')?.textContent).toContain('prefers-color-scheme')
  })
})

describe('Page templates', () => {
  const page = (over: Record<string, unknown> = {}) => ({ id: 3, title: 'About us', ...over }) as never
  const props = { blocks: baseBlocks, hero: null, isDraft: false, page: page() }

  it('renders the draft placeholder when there is no page', () => {
    const doc = d(<DefaultPage {...props} page={null} />)
    expect(doc.querySelector('article')?.getAttribute('data-template')).toBe('default')
    expect(doc.querySelector('h1')?.textContent).toBe('Draft preview')
  })

  it('stamps data-template per variant', () => {
    expect(d(<DefaultPage {...props} />).querySelector('article')?.getAttribute('data-template')).toBe('default')
    expect(d(<FullWidthPage {...props} />).querySelector('article')?.getAttribute('data-template')).toBe('full-width')
    expect(d(<LandingPage {...props} />).querySelector('article')?.getAttribute('data-template')).toBe('landing')
    expect(makePageTemplate('x').displayName).toBe('PageTemplate(x)')
  })

  it('renders title, hero and the block layout', () => {
    const doc = d(
      <DefaultPage
        {...props}
        hero={{ alt: 'H', height: 1, url: '/h.png', width: 2 }}
        page={page({ layout: [{ blockType: 'pullQuote', id: 'q', quote: 'Hi' }] })}
      />,
    )
    expect(doc.querySelector('article.page h1')?.textContent).toBe('About us')
    const hero = doc.querySelector('img.hero')!
    expect(hero.getAttribute('src')).toBe('/h.png')
    expect(hero.hasAttribute('data-img')).toBe(true)
    expect(doc.querySelector('.layout .block-pullQuote blockquote')).not.toBeNull()
  })

  it('shows a body placeholder only when drafting an empty layout', () => {
    expect(d(<DefaultPage {...props} isDraft />).querySelector('.dek')?.textContent).toBe('Body')
    const published = d(<DefaultPage {...props} />)
    expect(published.querySelector('.dek')).toBeNull()
    expect(published.querySelector('img')).toBeNull()
    expect(published.querySelector('.layout')).toBeNull()
  })
})

describe('Single', () => {
  const props = {
    author: 'Ann',
    blocks: baseBlocks,
    categories: null,
    date: '5 March 2026',
    hero: null,
    isDraft: false,
    post: post(),
    readingTime: '3 min',
    settings,
  }

  it('renders the draft placeholder without a post', () => {
    const doc = d(<Single {...props} post={null} />)
    expect(doc.querySelector('h1')?.textContent).toBe('Draft preview')
  })

  it('renders the password form and the failure alert for a locked post', () => {
    const action = vi.fn()
    const ok = d(<Single {...props} locked={{ action: action as never, failed: false }} post={post({ title: 'Secret' })} />)
    expect(ok.querySelector('h1')?.textContent).toBe('Protected: Secret')
    expect(ok.querySelector('input[type="password"]')?.hasAttribute('required')).toBe(true)
    expect(ok.querySelector('button[data-btn]')?.textContent).toBe('Unlock')
    expect(ok.querySelector('[role="alert"]')).toBeNull()
    const failed = d(<Single {...props} locked={{ action: action as never, failed: true }} />)
    expect(failed.querySelector('[role="alert"]')?.textContent).toContain('not correct')
  })

  it('renders meta line, excerpt, rich content, hero, adjacent links and the comments slot', () => {
    const doc = d(
      <Single
        {...props}
        adjacent={{ next: null, previous: { href: '/posts/old', title: 'Old' } }}
        categories="News, Life"
        commentsSlot={<section id="comments">C</section>}
        hero={{ alt: 'Hero', height: 1, url: '/h.png', width: 2 }}
        post={post({ content: lexical(paragraph(text('Body copy'))), excerpt: 'Dek here' })}
      />,
    )
    expect(doc.querySelector('h1')?.textContent).toBe('Hello')
    expect(doc.querySelector('time')?.textContent).toBe('5 March 2026')
    expect(doc.querySelector('.kicker')?.textContent).toBe('News, Life')
    expect(doc.querySelector('.meta-line')?.textContent).toContain('3 min')
    expect(doc.querySelector('.meta-line')?.textContent).toContain('Ann')
    expect(doc.querySelector('p.dek')?.textContent).toBe('Dek here')
    expect(doc.querySelector('.article-body .drop')?.textContent).toBe('Body')
    expect(doc.querySelector('img.hero')?.getAttribute('src')).toBe('/h.png')
    expect(doc.querySelector('nav.post-navigation .post-navigation-prev')).not.toBeNull()
    expect(doc.querySelector('#comments')?.textContent).toBe('C')
  })

  it('prefers the block layout over legacy content', () => {
    const doc = d(
      <Single
        {...props}
        post={post({ content: lexical(paragraph(text('Legacy'))), layout: [{ blockType: 'pullQuote', id: 'q', quote: 'New' }] })}
      />,
    )
    expect(doc.querySelector('.layout blockquote')?.textContent).toContain('New')
    expect(doc.querySelector('.article-body')).toBeNull()
  })

  it('falls back to Unpublished, 1 min and no optional parts for a bare published post', () => {
    const doc = d(<Single {...props} date={null} readingTime={null} />)
    expect(doc.querySelector('time')).toBeNull()
    expect(doc.querySelector('.meta-line')?.textContent).toContain('Unpublished')
    expect(doc.querySelector('.meta-line')?.textContent).toContain('1 min')
    expect(doc.querySelector('.kicker')).toBeNull()
    expect(doc.querySelector('p.dek')).toBeNull()
    expect(doc.querySelector('img.hero, .hero-empty')).toBeNull()
    expect(doc.querySelector('nav.post-navigation')).toBeNull()
  })

  it('shows draft placeholders for excerpt, body and hero', () => {
    const doc = d(<Single {...props} isDraft />)
    expect(doc.querySelector('p.dek')?.textContent).toBe('Standfirst')
    expect([...doc.querySelectorAll('.dek')].map((n) => n.textContent)).toContain('Body')
    expect(doc.querySelector('.hero-empty')?.textContent).toBe('Hero image')
  })
})

describe('Comments', () => {
  const comment = (id: number, over: Record<string, unknown> = {}) => ({
    authorName: `Author ${id}`,
    authorUrl: null,
    body: 'First para\n\nSecond para',
    children: [],
    createdAt: '2026-03-05T12:00:00.000Z',
    id,
    ...over,
  })
  const form = { action: vi.fn(), loggedInAs: null, parentId: null, parentName: 'Zed', postId: 9, requireNameEmail: true, token: 't' }
  const props = {
    closedMessage: null,
    count: 0,
    form,
    formatDate: (iso: string) => `fmt:${iso.slice(0, 10)}`,
    open: true,
    postPath: '/posts/hello',
    postTitle: 'Hello',
    settings: { requireNameEmail: true, threadDepth: 2 },
    threads: [],
  } as never

  const c = (over: Record<string, unknown> = {}) => d(<Comments {...(props as CommentsTemplateProps)} {...(over as Partial<CommentsTemplateProps>)} />)

  it('open and empty: heading, empty message, form', () => {
    const doc = c()
    expect(doc.querySelector('section#comments')?.getAttribute('aria-labelledby')).toBe('comments-title')
    expect(doc.querySelector('#comments-title')?.textContent).toBe('Comments')
    expect(doc.querySelector('.comments-empty')?.textContent).toBe('No comments yet. Be the first.')
    expect(doc.querySelector('.comment-respond-title')?.textContent).toBe('Leave a comment')
    expect(doc.querySelector('[data-testid="comment-form"]')?.getAttribute('data-post')).toBe('9')
    expect(doc.querySelector('.comments-closed')).toBeNull()
  })

  it('closed and empty: uses the custom or the default message and no form', () => {
    const custom = c({ closedMessage: 'Closed after 30 days', open: false })
    expect(custom.querySelector('.comments-empty')?.textContent).toBe('No comments.')
    expect(custom.querySelector('.comments-closed')?.textContent).toBe('Closed after 30 days')
    expect(custom.querySelector('form')).toBeNull()
    expect(c({ open: false }).querySelector('.comments-closed')?.textContent).toBe('Comments are closed.')
  })

  it('pluralises the count in the heading', () => {
    expect(c({ count: 1, threads: [comment(1)] }).querySelector('#comments-title')?.textContent).toBe('1 comment')
    expect(c({ count: 4, threads: [comment(1)] }).querySelector('#comments-title')?.textContent).toBe('4 comments')
  })

  it('renders a thread with author links, dates, paragraphs and reply links', () => {
    const doc = c({
      count: 3,
      threads: [
        comment(1, { authorUrl: 'https://a.test', children: [comment(2, { children: [comment(3)] })] }),
      ],
    })
    expect(doc.querySelector('ol.comment-list > li#comment-1')).not.toBeNull()
    const link = doc.querySelector('#comment-1 .comment-author a')!
    expect(link.getAttribute('href')).toBe('https://a.test')
    expect(link.getAttribute('rel')).toBe('nofollow ugc noopener')
    expect(doc.querySelector('#comment-2 .comment-author a')).toBeNull()
    expect(doc.querySelector('#comment-1 .comment-date')?.getAttribute('href')).toBe('#comment-1')
    expect(doc.querySelector('#comment-1 time')?.textContent).toBe('fmt:2026-03-05')
    expect(doc.querySelectorAll('#comment-1 > article .comment-text p')).toHaveLength(2)
    expect(doc.querySelector('ol.comment-children #comment-2')).not.toBeNull()
    // threadDepth 2: only level 1 can be replied to (replies would exceed the depth otherwise)
    expect(doc.querySelector('#comment-1 > article .comment-reply-link')?.getAttribute('href')).toBe('/posts/hello?replyTo=1#respond')
    expect(doc.querySelector('#comment-2 > article .comment-reply')).toBeNull()
    expect(doc.querySelector('#comment-3 > article .comment-reply')).toBeNull()
  })

  it('allows replying one level deeper with a higher thread depth', () => {
    const doc = c({ count: 2, settings: { requireNameEmail: true, threadDepth: 3 }, threads: [comment(1, { children: [comment(2, { children: [comment(3)] })] })] })
    expect(doc.querySelector('#comment-2 > article .comment-reply-link')).not.toBeNull()
    expect(doc.querySelector('#comment-3 > article .comment-reply')).toBeNull()
  })

  it('shows no reply links when comments are closed', () => {
    const doc = c({ count: 1, open: false, threads: [comment(1)] })
    expect(doc.querySelector('.comment-reply')).toBeNull()
    expect(doc.querySelector('.comments-empty')).toBeNull()
  })
})

describe('theme definition and manifest', () => {
  it('wires the manifest, templates, blocks and layout', () => {
    expect(base.slug).toBe('base')
    expect(manifest.supports.menus).toEqual(['header', 'footer'])
    expect(Object.keys(manifest.pageTemplates ?? {})).toEqual(['default', 'full-width', 'landing'])
    expect(base.blocks).toBe(baseBlocks)
    expect(base.templates.single).toBe(Single)
    expect(base.templates.pageTemplates).toMatchObject({
      default: { component: DefaultPage, label: 'Default' },
      'full-width': { component: FullWidthPage },
      landing: { component: LandingPage },
    })
    expect(typeof base.Layout).toBe('function')
  })
})
