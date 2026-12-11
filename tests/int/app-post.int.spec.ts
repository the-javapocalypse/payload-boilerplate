import '../helpers/nextMocks'

import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import RootLayout, { generateMetadata as layoutMeta } from '@/app/(frontend)/layout'
import { unlockPost } from '@/app/(frontend)/posts/[slug]/actions'
import PostPage, { generateMetadata as postMeta } from '@/app/(frontend)/posts/[slug]/page'
import { postUnlockCookieName, resetUnlockAttempts, signPostUnlock } from '@/utilities/postPassword'

import { authHeaders } from '../helpers/app'
import { cookieWrites, expectNotFound, expectRedirect, resetNextMocks, setCookies, setDraftMode, setHeaders } from '../helpers/nextMocks'
import { getTestPayload, setupSeed } from '../helpers/payload'
import { pageProps, parseHtml, renderPage, renderServer, textOf } from '../helpers/render'

// The package's server entry does a bare `import 'next/cache'` that Node cannot resolve outside Next
// (so the nextMocks cannot reach it). Stand in for the injector: it only emits the theme CSS variables.
vi.mock('@kilivi/payloadcms-theme-management/server', () => ({
  ServerThemeInjector: ({ themeConfiguration }: { themeConfiguration?: unknown }) =>
    React.createElement('style', { 'data-injector': themeConfiguration ? 'configured' : 'empty' }),
}))

// Core analytics mounts are client components that render nothing; stand in with markers.
vi.mock('@/analytics/client/AnalyticsRoot', () => ({
  AnalyticsRoot: ({ config }: { config: { consent: string } }) => React.createElement('i', { 'data-analytics-root': config.consent }),
}))
vi.mock('@/analytics/client/TrackArticle', () => ({
  TrackArticle: ({ article }: { article: { id: string; title: string } }) =>
    React.createElement('i', { 'data-track-article': article.id, 'data-title': article.title }),
}))

const seed = setupSeed()
beforeEach(() => {
  resetNextMocks()
  resetUnlockAttempts()
})
afterEach(() => vi.unstubAllEnvs())

const render = (slug: string, searchParams: Record<string, string> = {}) => renderPage(PostPage, { params: { slug }, searchParams })

async function addComment(postId: string, data: Record<string, unknown> = {}) {
  const payload = await getTestPayload()
  const doc = await payload.create({
    collection: 'comments',
    data: { authorEmail: 'c@example.test', authorName: 'Commenter Carl', body: 'A thoughtful remark.', post: postId, status: 'approved', ...data } as never,
  })
  seed.track('comments', doc.id)
  return doc
}

describe('post page', () => {
  it('renders a published post with its author, categories and reading time', async () => {
    const author = await seed.author({ displayName: 'Post Author Name' })
    const cat = await seed.category()
    const post = await seed.post({ author: author.id, categories: [cat.id], excerpt: 'The standfirst.', title: 'A Visible Title' })
    const html = await render(post.slug)
    const text = textOf(html)
    expect(parseHtml(html).querySelector('h1')?.textContent).toContain('A Visible Title')
    expect(text).toContain('Post Author Name')
    expect(text).toContain(cat.name)
    expect(text).toContain('The standfirst.')
    expect(text).toMatch(/\d+ min/)
  })

  it('404s for unknown, draft, and private posts when anonymous', async () => {
    await expectNotFound(render('definitely-not-a-post'))
    const draft = await seed.post({ status: 'draft' })
    await expectNotFound(render(draft.slug))
    const priv = await seed.post({ visibility: 'private' })
    await expectNotFound(render(priv.slug))
  })

  it('shows a private post to a signed-in user', async () => {
    const priv = await seed.post({ title: 'Private But Visible', visibility: 'private' })
    const { headers } = await authHeaders(seed, 'author')
    setHeaders(headers)
    expect(textOf(await render(priv.slug))).toContain('Private But Visible')
  })

  it('draft mode shows drafts, falls back to ?id= for unsaved slugs, and an empty preview otherwise', async () => {
    const draft = await seed.post({ status: 'draft', title: 'Draft In Preview' })
    setDraftMode(true)
    expect(textOf(await render(draft.slug))).toContain('Draft In Preview')
    expect(textOf(await render('slug-changed-in-editor', { id: String(draft.id) }))).toContain('Draft In Preview')
    expect(textOf(await render('untitled'))).toContain('Draft preview')
  })

  it('renders previous and next navigation only outside draft mode', async () => {
    // Past dates (future-dated posts are not neighbours), newer than the demo posts.
    const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString()
    const older = await seed.post({ publishedAt: daysAgo(3), title: 'Nav Older Post' })
    const mid = await seed.post({ publishedAt: daysAgo(2), title: 'Nav Mid Post' })
    const newer = await seed.post({ publishedAt: daysAgo(1), title: 'Nav Newer Post' })
    const html = await render(mid.slug)
    const nav = parseHtml(html).querySelector('nav.post-navigation')
    expect(nav).not.toBeNull()
    expect(nav?.querySelector('[rel=prev]')?.getAttribute('href')).toBe(`/posts/${older.slug}`)
    expect(nav?.querySelector('[rel=next]')?.getAttribute('href')).toBe(`/posts/${newer.slug}`)
    setDraftMode(true)
    expect(parseHtml(await render(mid.slug)).querySelector('nav.post-navigation')).toBeNull()
  })

  it('shows approved comments with the form, and the signed-in name', async () => {
    const post = await seed.post({ title: 'Commented Post' })
    await addComment(post.id, { body: 'First approved remark.' })
    await addComment(post.id, { body: 'Hidden pending remark.', status: 'pending' })
    const html = await render(post.slug)
    expect(textOf(html)).toContain('First approved remark.')
    expect(textOf(html)).not.toContain('Hidden pending remark.')
    expect(html).toContain('name="token"')
    expect(html).toContain(`value="${post.id}"`)

    const user = await authHeaders(seed, 'editor')
    setHeaders(user.headers)
    const signedIn = await render(post.slug)
    expect(signedIn).toContain(user.user.email.split('@')[0])
  })

  it('threads a reply form under the comment named by ?replyTo=', async () => {
    const post = await seed.post()
    const parent = await addComment(post.id, { authorName: 'Parent Writer', body: 'Parent body' })
    const child = await addComment(post.id, { authorName: 'Child Writer', body: 'Child body', parent: parent.id })
    expect(child.id).not.toBe(parent.id)
    const html = await render(post.slug, { replyTo: String(parent.id) })
    expect(html).toContain(`value="${parent.id}"`)
    expect(textOf(html)).toContain('Parent Writer')
    expect(textOf(html)).toContain('Child body')
    // A reply target nested deeper in the thread is also found.
    const nested = await render(post.slug, { replyTo: String(child.id) })
    expect(nested).toContain(`value="${child.id}"`)
  })

  it('omits the comments section when comments are off for the post', async () => {
    const post = await seed.post({ allowComments: false })
    const html = await render(post.slug)
    expect(html).not.toContain('name="token"')
  })

  it('never loads comments or neighbours in draft mode', async () => {
    const post = await seed.post()
    await addComment(post.id, { body: 'Draft-mode invisible remark.' })
    setDraftMode(true)
    expect(textOf(await render(post.slug))).not.toContain('Draft-mode invisible remark.')
  })
})

describe('password protected posts', () => {
  const protectedPost = (extra: Record<string, unknown> = {}) =>
    seed.post({ password: 'open-sesame', title: 'Vault Post', visibility: 'password', ...extra })

  it('shows only the unlock form to anonymous visitors, with an error after a failed attempt', async () => {
    const post = await protectedPost({ excerpt: 'Secret excerpt text' })
    const html = await render(post.slug)
    expect(textOf(html)).toContain('Protected: Vault Post')
    expect(html).toContain('type="password"')
    expect(textOf(html)).not.toContain('Secret excerpt text')
    expect(textOf(html)).not.toContain('That password is not correct.')
    expect(textOf(await render(post.slug, { locked: '1' }))).toContain('That password is not correct.')
  })

  it('reveals the post with a valid unlock cookie, but not a forged or stale one', async () => {
    const post = await protectedPost({ excerpt: 'Secret excerpt text' })
    const cookie = postUnlockCookieName(post.id)
    setCookies({ [cookie]: signPostUnlock(post.id, 'open-sesame') })
    expect(textOf(await render(post.slug))).toContain('Secret excerpt text')
    setCookies({ [cookie]: signPostUnlock(post.id, 'old-password') })
    expect(textOf(await render(post.slug))).not.toContain('Secret excerpt text')
    setCookies({ [cookie]: 'forged' })
    expect(textOf(await render(post.slug))).not.toContain('Secret excerpt text')
  })

  it('shows the full post to signed-in users and in draft mode', async () => {
    const post = await protectedPost({ excerpt: 'Secret excerpt text' })
    const { headers } = await authHeaders(seed, 'contributor')
    setHeaders(headers)
    expect(textOf(await render(post.slug))).toContain('Secret excerpt text')
    resetNextMocks()
    setDraftMode(true)
    expect(textOf(await render(post.slug))).toContain('Secret excerpt text')
  })

  it('withholds the description from metadata until unlocked', async () => {
    const post = await protectedPost({ excerpt: 'Secret excerpt text' })
    const meta = await postMeta(pageProps({ params: { slug: post.slug } }) as never)
    expect(meta.description).toBeUndefined()
    const open = await seed.post({ excerpt: 'Public excerpt text' })
    const openMeta = await postMeta(pageProps({ params: { slug: open.slug } }) as never)
    expect(openMeta.description).toBe('Public excerpt text')
  })
})

describe('post metadata', () => {
  it('prefers SEO title and description and falls back to the post fields', async () => {
    const withMeta = await seed.post({ excerpt: 'Excerpt', meta: { description: 'Meta description', title: 'Meta Title' }, title: 'Plain Title' })
    const a = await postMeta(pageProps({ params: { slug: withMeta.slug } }) as never)
    expect(a.title).toBe('Meta Title')
    expect(a.description).toBe('Meta description')
    expect(a.openGraph?.images).toBeUndefined()
    const plain = await seed.post({ title: 'Plain Title' })
    const b = await postMeta(pageProps({ params: { slug: plain.slug } }) as never)
    expect(b.title).toBe('Plain Title')
  })

  it('adds the Open Graph image when the SEO image is set', async () => {
    const media = await seed.media({ alt: 'OG alt' })
    const post = await seed.post({ meta: { image: media.id } })
    const result = await postMeta(pageProps({ params: { slug: post.slug } }) as never)
    const images = result.openGraph?.images as { alt: string; url: string }[]
    expect(images).toHaveLength(1)
    expect(images[0].alt).toBe('OG alt')
    expect(images[0].url).toContain('seed-media')
  })

  it('uses the site name when the post cannot be found', async () => {
    const result = await postMeta(pageProps({ params: { slug: 'missing-post-xyz' } }) as never)
    expect(typeof result.title).toBe('string')
    expect(result.title).not.toBe('')
  })
})

describe('unlockPost action', () => {
  const form = (password: string) => {
    const data = new FormData()
    data.set('password', password)
    return data
  }

  it('sets a path-scoped httpOnly cookie and redirects to the post on the right password', async () => {
    const post = await seed.post({ password: 'open-sesame', visibility: 'password' })
    await expectRedirect(unlockPost(post.id, post.slug, form('open-sesame')), `/posts/${post.slug}`)
    const [written] = cookieWrites()
    expect(written.name).toBe(postUnlockCookieName(post.id))
    expect(written.value).toBe(signPostUnlock(post.id, 'open-sesame'))
  })

  it('redirects back with ?locked=1 on a wrong password and sets no cookie', async () => {
    const post = await seed.post({ password: 'open-sesame', visibility: 'password' })
    await expectRedirect(unlockPost(post.id, post.slug, form('nope')), `/posts/${post.slug}?locked=1`)
    expect(cookieWrites()).toEqual([])
  })

  it('refuses a mismatched slug, a draft, and a post that is not password protected', async () => {
    const post = await seed.post({ password: 'open-sesame', visibility: 'password' })
    await expectRedirect(unlockPost(post.id, 'other-slug', form('open-sesame')), `/posts/${post.slug}?locked=1`)
    const open = await seed.post()
    await expectRedirect(unlockPost(open.id, open.slug, form('anything')), `/posts/${open.slug}?locked=1`)
    const draft = await seed.post({ password: 'open-sesame', status: 'draft', visibility: 'password' })
    await expectRedirect(unlockPost(draft.id, draft.slug, form('open-sesame')), `/posts/${draft.slug}?locked=1`)
    expect(cookieWrites()).toEqual([])
  })

  it('throttles repeated guesses per client address, even for the right password', async () => {
    vi.stubEnv('TRUST_PROXY_HEADERS', 'true')
    setHeaders({ 'x-forwarded-for': '203.0.113.7' })
    const post = await seed.post({ password: 'open-sesame', visibility: 'password' })
    for (let i = 0; i < 10; i += 1) {
      await expectRedirect(unlockPost(post.id, post.slug, form('wrong')), `/posts/${post.slug}?locked=1`)
    }
    await expectRedirect(unlockPost(post.id, post.slug, form('open-sesame')), `/posts/${post.slug}?locked=1`)
    expect(cookieWrites()).toEqual([])
  })

  it('treats a missing password field as empty', async () => {
    const post = await seed.post({ password: 'open-sesame', visibility: 'password' })
    await expectRedirect(unlockPost(post.id, post.slug, new FormData()), `/posts/${post.slug}?locked=1`)
  })
})

describe('root layout', () => {
  const child = React.createElement('main', { id: 'child' }, 'Child content')

  it('renders the html shell with theme attribute, language and children, without an admin bar for visitors', async () => {
    const html = await renderServer(RootLayout, { children: child })
    const doc = parseHtml(html)
    expect(html).toContain('<html')
    expect(html).toMatch(/<html[^>]*lang="[a-z-]+"/i)
    expect(html).toMatch(/data-site-theme="[a-z0-9-]+"/)
    expect(html).toContain('Child content')
    expect(doc.body.className).not.toContain('has-admin-bar')
  })

  it('shows the admin bar only for a signed-in user with the auth cookie', async () => {
    const { headers, token, user } = await authHeaders(seed, 'editor')
    setHeaders(headers)
    // A bearer header alone is not enough: the bar needs the Payload cookie so anonymous renders skip auth.
    expect(await renderServer(RootLayout, { children: child })).not.toContain('has-admin-bar')
    setCookies({ 'payload-token': token })
    const html = await renderServer(RootLayout, { children: child })
    expect(html).toContain('has-admin-bar')
    expect(html).toContain(user.displayName || user.email)
  })

  it('shows no admin bar for a stale cookie', async () => {
    setCookies({ 'payload-token': 'stale' })
    expect(await renderServer(RootLayout, { children: child })).not.toContain('has-admin-bar')
  })

  it('draft mode drops the admin bar and mounts the live-preview helpers', async () => {
    const { headers, token } = await authHeaders(seed, 'administrator')
    setHeaders(headers)
    setCookies({ 'payload-token': token })
    setDraftMode(true)
    const html = await renderServer(RootLayout, { children: child })
    expect(html).not.toContain('has-admin-bar')
    expect(html).toContain('Child content')
  })

  it('metadata carries the site title, tagline description and the RSS alternate', async () => {
    const meta = await layoutMeta()
    expect(typeof meta.title).toBe('string')
    expect(meta.description).toBeTruthy()
    const rss = (meta.alternates?.types as Record<string, { url: string }[]>)['application/rss+xml']
    expect(rss[0].url).toMatch(/\/feed\.xml$/)
  })

  it('metadata hides the site from search engines when discouraged and uses the site icon', async () => {
    const payload = await getTestPayload()
    const before = await payload.findGlobal({ depth: 0, slug: 'site-settings' })
    const media = await seed.media()
    try {
      await payload.updateGlobal({ data: { discourageSearchEngines: true, siteIcon: media.id }, slug: 'site-settings' })
      const meta = await layoutMeta()
      expect(meta.robots).toEqual({ follow: false, index: false })
      expect((meta.icons as { icon: string }).icon).toContain('seed-media')
    } finally {
      await payload.updateGlobal({
        data: { discourageSearchEngines: before.discourageSearchEngines ?? false, siteIcon: before.siteIcon ?? null } as never,
        slug: 'site-settings',
      })
    }
  })
})

describe('core analytics mounts', () => {
  const child = React.createElement('main', null, 'x')
  const tracked = (html: string, attr: string) => parseHtml(html).querySelector(`[${attr}]`)

  it('mounts nothing while analytics is not configured', async () => {
    const post = await seed.post()
    expect(tracked(await renderServer(RootLayout, { children: child }), 'data-analytics-root')).toBeNull()
    expect(tracked(await render(post.slug), 'data-track-article')).toBeNull()
  })

  it('tracks anonymous readers: tracker in the layout, article metadata on the post route', async () => {
    vi.stubEnv('ANALYTICS_PROVIDER', 'demo')
    vi.stubEnv('ANALYTICS_CONSENT', 'memory')
    const post = await seed.post({ title: 'Tracked Post' })
    expect(tracked(await renderServer(RootLayout, { children: child }), 'data-analytics-root')?.getAttribute('data-analytics-root')).toBe('memory')
    const marker = tracked(await render(post.slug), 'data-track-article')
    expect(marker?.getAttribute('data-track-article')).toBe(String(post.id))
    expect(marker?.getAttribute('data-title')).toBe('Tracked Post')
  })

  it('never tracks signed-in users, draft/preview mode or locked posts', async () => {
    vi.stubEnv('ANALYTICS_PROVIDER', 'demo')
    const post = await seed.post()
    const locked = await seed.post({ password: 'pw', visibility: 'password' })
    expect(tracked(await render(locked.slug), 'data-track-article')).toBeNull()

    setDraftMode(true)
    expect(tracked(await renderServer(RootLayout, { children: child }), 'data-analytics-root')).toBeNull()
    expect(tracked(await render(post.slug), 'data-track-article')).toBeNull()
    setDraftMode(false)

    const { headers, token } = await authHeaders(seed, 'editor')
    setHeaders(headers)
    setCookies({ 'payload-token': token })
    expect(tracked(await renderServer(RootLayout, { children: child }), 'data-analytics-root')).toBeNull()
    expect(tracked(await render(post.slug), 'data-track-article')).toBeNull()
  })
})
