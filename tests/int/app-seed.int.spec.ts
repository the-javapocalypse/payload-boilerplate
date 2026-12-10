import '../helpers/nextMocks'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { seed as runSeed } from '@/seed'
import { seedPatterns } from '@/seedPatterns'

import { getTestPayload } from '../helpers/payload'

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

afterEach(() => vi.unstubAllGlobals())

async function heroPosts() {
  const payload = await getTestPayload()
  const posts = await payload.find({ collection: 'posts', depth: 0, draft: true, limit: 100, where: { hero: { exists: true } } })
  return posts.docs
}

/** Deletes one demo post that carries a hero image so the seed recreates it (hero fetch included). */
async function removeHeroPost() {
  const payload = await getTestPayload()
  const [post] = await heroPosts()
  expect(post, 'the demo content has hero posts').toBeTruthy()
  const hero = post.hero
  await payload.delete({ collection: 'posts', id: post.id, trash: false })
  if (typeof hero === 'number') await payload.delete({ collection: 'media', id: hero }).catch(() => undefined)
  return post.slug
}

describe('seed', () => {
  it('is idempotent: running it again creates nothing', async () => {
    const payload = await getTestPayload()
    const count = async (collection: 'categories' | 'pages' | 'posts' | 'tags') => (await payload.count({ collection, trash: true })).totalDocs
    const before = [await count('posts'), await count('pages'), await count('categories'), await count('tags')]
    await runSeed(payload)
    expect([await count('posts'), await count('pages'), await count('categories'), await count('tags')]).toEqual(before)
  })

  it('stores a downloaded hero image on a recreated post', async () => {
    const payload = await getTestPayload()
    const slug = await removeHeroPost()
    vi.stubGlobal('fetch', vi.fn(async () => new Response(PNG, { headers: { 'content-type': 'image/png; charset=binary' }, status: 200 })))
    await runSeed(payload)
    const [post] = (await payload.find({ collection: 'posts', depth: 1, draft: true, where: { slug: { equals: slug } } })).docs
    expect(post.hero).toMatchObject({ mimeType: 'image/png' })
    expect(typeof post.hero === 'object' && post.hero?.alt).toBeTruthy()
    // Remove the stub image (and its file in ./media) so nothing is left behind.
    if (post.hero && typeof post.hero === 'object') await payload.delete({ collection: 'media', id: post.hero.id })
  })

  it('creates the post without a hero when the image download answers an error status', async () => {
    const payload = await getTestPayload()
    const slug = await removeHeroPost()
    const warn = vi.spyOn(payload.logger, 'warn').mockImplementation(() => undefined)
    vi.stubGlobal('fetch', vi.fn(async () => new Response('gone', { status: 404 })))
    try {
      await runSeed(payload)
      const [post] = (await payload.find({ collection: 'posts', depth: 0, draft: true, where: { slug: { equals: slug } } })).docs
      expect(post).toBeTruthy()
      expect(post.hero ?? null).toBeNull()
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('Could not fetch hero image (404)'))
    } finally {
      warn.mockRestore()
    }
  })

  it('creates the post without a hero when the download throws', async () => {
    const payload = await getTestPayload()
    const slug = await removeHeroPost()
    const warn = vi.spyOn(payload.logger, 'warn').mockImplementation(() => undefined)
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('offline'))))
    try {
      await runSeed(payload)
      const [post] = (await payload.find({ collection: 'posts', depth: 0, draft: true, where: { slug: { equals: slug } } })).docs
      expect(post).toBeTruthy()
      expect(post.hero ?? null).toBeNull()
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('Could not store hero image'))
    } finally {
      warn.mockRestore()
    }
  })
})

describe('seedPatterns', () => {
  it('creates nothing when every preset already exists', async () => {
    const payload = await getTestPayload()
    const before = (await payload.count({ collection: 'presets' })).totalDocs
    await seedPatterns(payload)
    expect((await payload.count({ collection: 'presets' })).totalDocs).toBe(before)
    expect(before).toBeGreaterThan(0)
  })

  it('fails loudly when the preview image does not get a numeric id', async () => {
    const created: unknown[] = []
    const fake = {
      create: async (args: { collection: string }) => {
        created.push(args.collection)
        return { id: 'not-a-number' }
      },
      find: async () => ({ docs: [] }),
    }
    await expect(seedPatterns(fake as never)).rejects.toThrow(/did not receive a numeric id/)
    expect(created).toEqual(['media'])
  })

  it('reuses an existing preview image instead of creating a new one', async () => {
    const calls: string[] = []
    const fake = {
      create: async (args: { collection: string; data: { preview?: number } }) => {
        calls.push(args.collection)
        return { id: 1 }
      },
      find: async (args: { collection: string }) => {
        calls.push(`find:${args.collection}`)
        return args.collection === 'media' ? { docs: [{ id: 77 }] } : { docs: [] }
      },
    }
    await seedPatterns(fake as never)
    expect(calls).not.toContain('media')
    expect(calls.filter((c) => c === 'presets')).not.toHaveLength(0)
  })
})
