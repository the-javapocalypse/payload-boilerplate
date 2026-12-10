import '../helpers/nextMocks'

import { beforeEach, describe, expect, it } from 'vitest'

import { GET as redirectsGET } from '@/app/(frontend)/next/redirects/route'
import { POST as previewStatePOST } from '@/app/(frontend)/next/preview-state/route'
import NotFound from '@/app/(frontend)/not-found'
import { isAdmin } from '@/access'

import { resetNextMocks, setDraftMode } from '../helpers/nextMocks'
import { getTestPayload, setupSeed } from '../helpers/payload'
import { renderServer } from '../helpers/render'
import { callRoute } from '../helpers/routes'

const seed = setupSeed()

beforeEach(resetNextMocks)

describe('payload harness', () => {
  it('seeds published and draft content with unique slugs, then cleans up', async () => {
    const payload = await getTestPayload()
    const author = await seed.author()
    const category = await seed.category()
    const tag = await seed.tag()
    const media = await seed.media()
    const post = await seed.post({ author: author.id, categories: [category.id], tags: [tag.id] })
    const draft = await seed.post({ status: 'draft' })
    const page = await seed.page()

    expect(post._status).toBe('published')
    expect(draft._status).toBe('draft')
    expect(post.slug).not.toBe(draft.slug)
    expect(page.slug).toMatch(/^seed-page-/)
    expect(media.filename).toMatch(/^seed-media-/)
    expect((await payload.findByID({ collection: 'posts', id: post.id, depth: 0 })).slug).toBe(post.slug)

    await seed.cleanup()
    const left = await payload.find({ collection: 'posts', where: { slug: { equals: post.slug } }, draft: true })
    expect(left.totalDocs).toBe(0)
    expect((await payload.find({ collection: 'media', where: { id: { equals: media.id } } })).totalDocs).toBe(0)
  })

  it('logs in as each role', async () => {
    const admin = await seed.loginAs('administrator')
    const editor = await seed.loginAs('editor')
    expect(admin.collection).toBe('users')
    expect(isAdmin({ req: { user: admin } } as never)).toBe(true)
    expect(isAdmin({ req: { user: editor } } as never)).toBe(false)
  })
})

describe('route and page helpers against Payload', () => {
  it('calls a GET route handler', async () => {
    const res = await callRoute(redirectsGET, '/next/redirects')
    expect(res.status).toBe(200)
    expect(typeof (await res.json())).toBe('object')
  })

  it('rejects preview-state without an allowed origin or draft mode', async () => {
    const noOrigin = await callRoute(previewStatePOST, '/next/preview-state', { json: {}, method: 'POST' })
    expect(noOrigin.status).toBe(403)
    const notDraft = await callRoute(previewStatePOST, '/next/preview-state', {
      headers: { origin: 'http://localhost:3000' },
      json: {},
      method: 'POST',
    })
    expect(notDraft.status).toBe(403)
    setDraftMode(true)
    const noUser = await callRoute(previewStatePOST, '/next/preview-state', {
      headers: { origin: 'http://localhost:3000' },
      json: {},
      method: 'POST',
    })
    expect(noUser.status).toBe(403)
  })

  it('renders an async server component that loads the active theme', async () => {
    const html = await renderServer(NotFound)
    expect(html.length).toBeGreaterThan(0)
  })
})
