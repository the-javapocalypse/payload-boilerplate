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

/** A demo post that the seed defines with a hero image URL (see `src/seed.ts`). */
const HERO_POST_SLUG = 'out-of-office'

/**
 * Deletes a demo post that the seed creates with a hero image, so the next seed run recreates it
 * (hero fetch included). Looked up by slug, not by an existing hero: when the image host refuses
 * the download (CI runners get a 405), the demo post exists without a hero.
 */
async function removeHeroPost() {
  const payload = await getTestPayload()
  const [post] = (
    await payload.find({ collection: 'posts', depth: 0, draft: true, limit: 1, trash: true, where: { slug: { equals: HERO_POST_SLUG } } })
  ).docs
  expect(post, 'the demo content has the hero post').toBeTruthy()
  const hero = post.hero
  await payload.delete({ collection: 'posts', id: post.id, trash: false })
  if (typeof hero === 'string') await payload.delete({ collection: 'media', id: hero }).catch(() => undefined)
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

  it('fails loudly when the preview image does not get an id', async () => {
    const created: unknown[] = []
    const fake = {
      create: async (args: { collection: string }) => {
        created.push(args.collection)
        return { id: 12345 }
      },
      find: async () => ({ docs: [] }),
    }
    await expect(seedPatterns(fake as never)).rejects.toThrow(/did not receive an id/)
    expect(created).toEqual(['media'])
  })

  it('reuses an existing preview image instead of creating a new one', async () => {
    const calls: string[] = []
    const fake = {
      create: async (args: { collection: string; data: { preview?: string } }) => {
        calls.push(args.collection)
        return { id: 'img1' }
      },
      find: async (args: { collection: string }) => {
        calls.push(`find:${args.collection}`)
        return args.collection === 'media' ? { docs: [{ id: 'img77' }] } : { docs: [] }
      },
    }
    await seedPatterns(fake as never)
    expect(calls).not.toContain('media')
    expect(calls.filter((c) => c === 'presets')).not.toHaveLength(0)
  })
})
