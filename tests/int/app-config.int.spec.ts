import '../helpers/nextMocks'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { Embed } from '@/blocks/Embed'
import { Comments } from '@/collections/Comments'
import { Pages } from '@/collections/Pages'
import { Posts } from '@/collections/Posts'
import { Users } from '@/collections/Users'
import { SiteSettings } from '@/globals/SiteSettings'
import { withBlockPresentation } from '@/blocks/presentation'
import config from '@/payload.config'
import { siteConfig } from '@/site.config'

import { getTestPayload, setupSeed } from '../helpers/payload'
import { fakeReq, fakeUser } from '../helpers/users'

const seed = setupSeed()
afterEach(() => vi.unstubAllEnvs())

type Handler = (req: unknown) => Promise<Response>
async function seoCall(kind: 'description' | 'title' | 'url', body: Record<string, unknown>, user: unknown = fakeUser('administrator')) {
  const payload = await getTestPayload()
  const endpoint = payload.config.endpoints.find((e) => e.path === `/plugin-seo/generate-${kind}`)
  if (!endpoint) throw new Error(`missing seo endpoint ${kind}`)
  const req = { data: body, json: async () => body, payload, t: (key: string) => key, user }
  const res = await (endpoint.handler as unknown as Handler)(req)
  return ((await res.json()) as { result: string }).result
}

describe('payload config assembly', () => {
  it('registers the content collections, globals and plugin-provided ones', async () => {
    const payload = await getTestPayload()
    const slugs = payload.config.collections.map((c) => c.slug)
    for (const slug of ['posts', 'pages', 'categories', 'tags', 'comments', 'media', 'users', 'reusable-blocks', 'menus', 'redirects', 'forms', 'form-submissions', 'presets']) {
      expect(slugs).toContain(slug)
    }
    const globals = payload.config.globals.map((g) => g.slug)
    expect(globals).toEqual(expect.arrayContaining(['site-settings', 'themes', 'appearance-settings']))
  })

  it('uses a throwaway MongoDB database, never the real one', async () => {
    const payload = await getTestPayload()
    const adapter = payload.db as unknown as { connection: { name: string } }
    expect(adapter.connection.name).toBe(process.env.INT_DB_NAME || 'ooo-int-test')
  })

  it('keeps uploads on local disk unless S3_BUCKET is set, then moves media to S3', async () => {
    const localMedia = (await config).collections.find((c) => c.slug === 'media')
    expect((localMedia?.upload as { disableLocalStorage?: boolean }).disableLocalStorage).not.toBe(true)

    vi.resetModules()
    vi.stubEnv('S3_BUCKET', 'ooo-test-bucket')
    vi.stubEnv('S3_ACCESS_KEY_ID', 'test')
    vi.stubEnv('S3_SECRET_ACCESS_KEY', 'test')
    const withS3 = await (await import('@/payload.config')).default
    const s3Media = withS3.collections.find((c) => c.slug === 'media')
    expect((s3Media?.upload as { disableLocalStorage?: boolean }).disableLocalStorage).toBe(true)
  })

  it('only runs the scheduled-jobs poller outside vitest', async () => {
    const resolved = await config
    const shouldAutoRun = resolved.jobs.shouldAutoRun as () => boolean | Promise<boolean>
    expect(await shouldAutoRun()).toBe(false)
    vi.stubEnv('VITEST', '')
    expect(await shouldAutoRun()).toBe(true)
    expect(resolved.jobs.autoRun).toEqual([
      { cron: '* * * * *', limit: 10, queue: 'default' },
      { cron: '* * * * *', limit: 10, queue: 'feeds' },
    ])
  })

  it('titles the admin after the site and mounts the custom dashboard and themes views', async () => {
    const resolved = await config
    expect(resolved.admin.meta?.titleSuffix).toBe(`- ${siteConfig.name}`)
    expect(resolved.admin.components?.views?.dashboard).toBeTruthy()
    expect((resolved.admin.components?.views as { themes?: { path?: string } }).themes?.path).toBe('/themes')
  })

  it('limits the Appearance global to administrators and editors', async () => {
    const payload = await getTestPayload()
    const appearance = payload.config.globals.find((g) => g.slug === 'appearance-settings')!
    const update = appearance.access!.update as (args: unknown) => boolean
    expect(update(fakeReq(fakeUser('administrator')))).toBe(true)
    expect(update(fakeReq(fakeUser('editor')))).toBe(true)
    expect(update(fakeReq(fakeUser('author')))).toBe(false)
    expect(update(fakeReq(null))).toBe(false)
  })

  it('previews the Customize (appearance) global on the home page through /next/preview', async () => {
    const payload = await getTestPayload()
    const appearance = payload.config.globals.find((g) => g.slug === 'appearance-settings')!
    const url = appearance.admin!.livePreview!.url as (args: unknown) => Promise<string>
    expect(await url({ data: {}, req: { payload } })).toBe('/next/preview?path=%2F')
  })

  it('locks form submissions: no public create or update, admins delete, staff read', async () => {
    const payload = await getTestPayload()
    const submissions = payload.config.collections.find((c) => c.slug === 'form-submissions')!
    const access = submissions.access as Record<string, (args: unknown) => unknown>
    expect(access.create(fakeReq(fakeUser('administrator')))).toBe(false)
    expect(access.update(fakeReq(fakeUser('administrator')))).toBe(false)
    expect(access.delete(fakeReq(fakeUser('administrator')))).toBe(true)
    expect(access.delete(fakeReq(fakeUser('editor')))).toBe(false)
    expect(access.read(fakeReq(fakeUser('editor')))).toBe(true)
    expect(access.read(fakeReq(fakeUser('author')))).toBe(false)
    const ipHash = submissions.fields.find((f) => 'name' in f && f.name === 'ipHash') as { access: Record<string, () => boolean> }
    expect(ipHash.access.read()).toBe(false)
    expect(ipHash.access.create()).toBe(false)
    expect(ipHash.access.update()).toBe(false)
  })

  it('limits forms, redirects and presets management to admin/editor, presets readable by any user', async () => {
    const payload = await getTestPayload()
    const accessOf = (slug: string) => payload.config.collections.find((c) => c.slug === slug)!.access as Record<string, (a: unknown) => unknown>
    for (const slug of ['forms', 'redirects']) {
      expect(accessOf(slug).create(fakeReq(fakeUser('editor')))).toBe(true)
      expect(accessOf(slug).create(fakeReq(fakeUser('author')))).toBe(false)
    }
    expect(accessOf('presets').read(fakeReq(fakeUser('contributor')))).toBe(true)
    expect(accessOf('presets').read(fakeReq(null))).toBe(false)
    expect(accessOf('presets').update(fakeReq(fakeUser('author')))).toBe(false)
    expect(accessOf('menus').read(fakeReq(null))).toBe(true)
    expect(accessOf('menus').update(fakeReq(fakeUser('author')))).toBe(false)
  })
})

describe('SEO plugin generators', () => {
  it('require a signed-in user with admin access', async () => {
    await expect(seoCall('title', { collectionSlug: 'posts', doc: { title: 'x' } }, null)).rejects.toBeTruthy()
  })

  it('titles a doc "<title> — <site title>" using the saved site title', async () => {
    const payload = await getTestPayload()
    const before = await payload.findGlobal({ depth: 0, slug: 'site-settings' })
    try {
      await payload.updateGlobal({ data: { siteTitle: '  Config Site  ' }, slug: 'site-settings' })
      expect(await seoCall('title', { collectionSlug: 'posts', doc: { title: '  My Post ' } })).toBe('My Post — Config Site')
      expect(await seoCall('title', { collectionSlug: 'pages', doc: {} })).toBe('Config Site')
    } finally {
      await payload.updateGlobal({ data: { siteTitle: before.siteTitle } as never, slug: 'site-settings' })
    }
  })

  it('falls back to the configured site name when the setting is blank or unreadable', async () => {
    const payload = await getTestPayload()
    const before = await payload.findGlobal({ depth: 0, slug: 'site-settings' })
    try {
      await payload.updateGlobal({ data: { siteTitle: '   ' }, slug: 'site-settings' })
      expect(await seoCall('title', { collectionSlug: 'posts', doc: { title: 'T' } })).toBe(`T — ${siteConfig.name}`)
    } finally {
      await payload.updateGlobal({ data: { siteTitle: before.siteTitle } as never, slug: 'site-settings' })
    }
    const spy = vi.spyOn(payload, 'findGlobal').mockRejectedValueOnce(new Error('db down'))
    try {
      expect(await seoCall('title', { collectionSlug: 'posts', doc: { title: 'T' } })).toBe(`T — ${siteConfig.name}`)
    } finally {
      spy.mockRestore()
    }
  })

  it('describes a doc with its excerpt, or an empty string', async () => {
    expect(await seoCall('description', { collectionSlug: 'posts', doc: { excerpt: 'Short summary' } })).toBe('Short summary')
    expect(await seoCall('description', { collectionSlug: 'posts', doc: { excerpt: 42 } })).toBe('')
  })

  it('builds the canonical path for posts and pages', async () => {
    expect(await seoCall('url', { collectionSlug: 'posts', doc: { slug: 'hello' } })).toBe('/posts/hello')
    expect(await seoCall('url', { collectionSlug: 'posts', doc: {} })).toBe('/')
    expect(await seoCall('url', { collectionSlug: 'pages', doc: { breadcrumbs: [{ url: '/a' }, { url: '/a/b' }], slug: 'b' } })).toBe('/a/b')
    expect(await seoCall('url', { collectionSlug: 'pages', doc: { breadcrumbs: [], slug: 'solo' } })).toBe('/solo')
    expect(await seoCall('url', { collectionSlug: 'pages', doc: {} })).toBe('/')
  })
})

describe('nested pages plugin', () => {
  it('builds breadcrumbs and the nested url from the parent chain', async () => {
    const parent = await seed.page({ title: 'Parent Label' })
    const child = await seed.page({ parent: parent.id, title: 'Child Label' })
    const payload = await getTestPayload()
    const found = await payload.findByID({ collection: 'pages', id: child.id, depth: 0 })
    const crumbs = found.breadcrumbs as { label: string; url: string }[]
    expect(crumbs.map((c) => c.label)).toEqual(['Parent Label', 'Child Label'])
    expect(crumbs[1].url).toBe(`/${parent.slug}/${child.slug}`)
  })
})

describe('preview paths', () => {
  const live = (collection: { admin?: { livePreview?: { url?: unknown } } }) =>
    (collection.admin!.livePreview!.url as (a: unknown) => string)

  it('posts preview through /next/preview with the slug and id', () => {
    expect(live(Posts)({ data: { id: 7, slug: 'hello' } })).toBe('/next/preview?path=%2Fposts%2Fhello%3Fid%3D7')
    expect((Posts.admin!.preview as (d: unknown) => string)({ slug: 'x' })).toBe('/next/preview?path=%2Fposts%2Fx')
    expect(live(Posts)({ data: null })).toBe('/next/preview?path=%2Fposts%2Funtitled')
    expect(live(Posts)({ data: { id: 'abc', slug: 5 } })).toBe('/next/preview?path=%2Fposts%2Funtitled%3Fid%3Dabc')
  })

  it('pages preview through /next/preview with the nested path', () => {
    const doc = { breadcrumbs: [{ url: '/about' }, { url: '/about/team' }], id: 3, slug: 'team' }
    expect(live(Pages)({ data: doc })).toBe(`/next/preview?path=${encodeURIComponent('/about/team?id=3')}`)
    expect((Pages.admin!.preview as (d: unknown) => string)(doc)).toBe(live(Pages)({ data: doc }))
    expect(live(Pages)({ data: null })).toContain('/next/preview?path=')
    expect(live(Pages)({ data: { id: {}, slug: 'x' } })).not.toContain('id=')
  })

  it('site settings preview the home page', () => {
    expect(SiteSettings.admin!.livePreview!.url).toBeTypeOf('function')
    expect((SiteSettings.admin!.livePreview!.url as () => string)()).toBe('/next/preview?path=%2F')
    expect((SiteSettings.admin!.preview as () => string)()).toBe('/next/preview?path=%2F')
  })
})

describe('Embed block url validation', () => {
  const urlField = Embed.fields.find((f) => 'name' in f && f.name === 'url') as unknown as { validate: (v: string | null | undefined) => true | string }

  it('accepts empty values and http(s) urls', () => {
    expect(urlField.validate('')).toBe(true)
    expect(urlField.validate(undefined)).toBe(true)
    expect(urlField.validate('https://youtu.be/abc')).toBe(true)
    expect(urlField.validate('http://example.test/x')).toBe(true)
  })

  it('rejects other protocols and non-urls with a helpful message', () => {
    expect(urlField.validate('ftp://example.test/x')).toBe('Enter a full http(s) URL.')
    expect(urlField.validate('javascript:alert(1)')).toBe('Enter a full http(s) URL.')
    expect(urlField.validate('not a url')).toBe('Enter a full http(s) URL.')
  })
})

describe('block presentation', () => {
  it('derives thumbnail, icon and group metadata from the block slug and label', () => {
    const block = withBlockPresentation({ slug: 'demo', fields: [], labels: { plural: 'Demos', singular: 'Demo' } }, 'Text')
    expect(block.imageURL).toBe('/blocks/demo.jpg')
    expect(block.imageAltText).toBe('Demo')
    expect(block.admin?.group).toBe('Text')
    expect(block.admin?.custom?.group).toBe('Text')
    expect(block.admin?.images?.icon).toEqual({ alt: 'Demo', url: '/blocks/demo-icon.svg' })
  })

  it('falls back to the slug without a string label and keeps existing admin settings', () => {
    const block = withBlockPresentation({ slug: 'plain', admin: { custom: { keep: true } }, fields: [] } as never, 'Media')
    expect(block.imageAltText).toBe('plain')
    expect(block.admin?.custom).toEqual({ group: 'Media', keep: true })
  })
})

describe('first user becomes administrator', () => {
  const hook = (Users.hooks!.beforeChange as ((args: unknown) => Promise<Record<string, unknown>>)[])[0]
  const run = (operation: string, totalDocs: number) =>
    hook({ data: { role: 'author' }, operation, req: { payload: { count: async () => ({ totalDocs }) } } })

  it('promotes the first user of a fresh install only', async () => {
    expect(await run('create', 0)).toEqual({ role: 'administrator' })
    expect(await run('create', 3)).toEqual({ role: 'author' })
    expect(await run('update', 0)).toEqual({ role: 'author' })
  })
})

describe('comment status default', () => {
  const statusField = Comments.fields.find((f) => 'name' in f && f.name === 'status') as unknown as {
    defaultValue: (a: { req: unknown }) => Promise<string>
  }
  const req = (settings: Record<string, unknown>) => ({ payload: { findGlobal: async () => settings } })

  it('is pending when the Discussion settings require approval, approved otherwise', async () => {
    expect(await statusField.defaultValue({ req: req({ commentsRequireApproval: true }) })).toBe('pending')
    expect(await statusField.defaultValue({ req: req({}) })).toBe('pending')
    expect(await statusField.defaultValue({ req: req({ commentsRequireApproval: false }) })).toBe('approved')
  })

  it('applies to a comment created without a status (local API)', async () => {
    const payload = await getTestPayload()
    const post = await seed.post()
    const before = await payload.findGlobal({ depth: 0, slug: 'site-settings' })
    try {
      await payload.updateGlobal({ data: { commentsRequireApproval: false }, slug: 'site-settings' })
      const doc = await payload.create({
        collection: 'comments',
        data: { authorEmail: 'd@example.test', authorName: 'Default D', body: 'No status given', post: post.id } as never,
      })
      seed.track('comments', doc.id)
      expect(doc.status).toBe('approved')
    } finally {
      await payload.updateGlobal({ data: { commentsRequireApproval: before.commentsRequireApproval ?? true } as never, slug: 'site-settings' })
    }
  })
})
