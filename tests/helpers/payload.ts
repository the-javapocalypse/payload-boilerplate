/**
 * Payload harness for int specs (they run against the throwaway SQLite DB from tests/setup/intDb.ts,
 * never ooo.db).
 *
 *   const payload = await getTestPayload()          // cached getPayload
 *   const seed = setupSeed()                          // registers afterAll cleanup of everything below
 *   const author = await seed.author()
 *   const cat = await seed.category()
 *   const post = await seed.post({ author: author.id, categories: [cat.id] })   // published
 *   const draft = await seed.post({ status: 'draft' })
 *   const page = await seed.page({ parent: otherPage.id })
 *   const img = await seed.media()                  // 1x1 PNG; written to ./media and removed on cleanup
 *   const admin = await seed.loginAs('administrator')  // Payload `user` for { user, overrideAccess: false }
 *
 * Slugs/emails are unique per call (`seed-<random>-<n>`), so parallel or re-run specs never collide.
 * Anything created through the kit is deleted in reverse dependency order at cleanup. Records you
 * create yourself are your responsibility: call `seed.track('collection', id)`.
 */
import { afterAll } from 'vitest'
import { getPayload, type Payload } from 'payload'

import config from '@/payload.config'
import type { Page, Post } from '@/payload-types'

import type { Role } from './users'

let cached: Promise<Payload> | undefined

/** The shared Payload instance (config loaded once per test file/worker). */
export function getTestPayload(): Promise<Payload> {
  cached ??= (async () => getPayload({ config: await config }))()
  return cached
}

type Id = number | string
type Kind = 'categories' | 'comments' | 'media' | 'pages' | 'posts' | 'tags' | 'users'

// Delete leaves before the records they point at.
const DELETE_ORDER: Kind[] = ['comments', 'posts', 'pages', 'media', 'categories', 'tags', 'users']

// 1x1 transparent PNG.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

export type SeedKit = ReturnType<typeof createSeed>

export function createSeed() {
  const run = Math.random().toString(36).slice(2, 8)
  let counter = 0
  const created: { id: Id; kind: Kind }[] = []

  const unique = (prefix: string) => `${prefix}-${run}-${++counter}`
  const track = (kind: Kind, id: Id) => void created.push({ id, kind })

  async function publish(collection: 'pages' | 'posts', data: Record<string, unknown>, status: 'draft' | 'published') {
    const payload = await getTestPayload()
    // Draft first, then publish: the same path the admin takes (and what existing specs do).
    const draft = await payload.create({ collection, data: { ...data, _status: 'draft' } as never, depth: 0, draft: true })
    track(collection, draft.id)
    if (status === 'draft') return draft
    return payload.update({ collection, id: draft.id, data: { _status: 'published' } as never, depth: 0 })
  }

  return {
    unique,
    track,

    async author(extra: Record<string, unknown> = {}) {
      return this.user('author', extra)
    },

    async user(role: Role = 'author', extra: Record<string, unknown> = {}) {
      const payload = await getTestPayload()
      const doc = await payload.create({
        collection: 'users',
        data: { email: `${unique('seed')}@example.test`, password: 'seed-pw-123456', role, ...extra } as never,
      })
      track('users', doc.id)
      return doc
    },

    /** A stored user of `role`, shaped as Payload expects for `{ user, overrideAccess: false }`. */
    async loginAs(role: Role) {
      const doc = await this.user(role)
      return { ...doc, collection: 'users' as const } as never as typeof doc & { collection: 'users' }
    },

    async category(extra: Record<string, unknown> = {}) {
      const payload = await getTestPayload()
      const name = unique('Seed Category')
      const doc = await payload.create({ collection: 'categories', data: { name, slug: '', ...extra } as never })
      track('categories', doc.id)
      return doc
    },

    async tag(extra: Record<string, unknown> = {}) {
      const payload = await getTestPayload()
      const doc = await payload.create({ collection: 'tags', data: { name: unique('Seed Tag'), slug: '', ...extra } as never })
      track('tags', doc.id)
      return doc
    },

    /** A post; published by default. Pass `status: 'draft'` for a draft. */
    async post(extra: Record<string, unknown> & { status?: 'draft' | 'published' } = {}) {
      const { status = 'published', ...rest } = extra
      const slug = (rest.slug as string | undefined) ?? unique('seed-post')
      return (await publish('posts', { slug, title: `Seed ${slug}`, ...rest }, status)) as Post
    },

    async page(extra: Record<string, unknown> & { status?: 'draft' | 'published' } = {}) {
      const { status = 'published', ...rest } = extra
      const slug = (rest.slug as string | undefined) ?? unique('seed-page')
      return (await publish('pages', { slug, title: `Seed ${slug}`, ...rest }, status)) as Page
    },

    async media(extra: Record<string, unknown> = {}) {
      const payload = await getTestPayload()
      const name = `${unique('seed-media')}.png`
      const doc = await payload.create({
        collection: 'media',
        data: { alt: 'seed image', ...extra } as never,
        file: { data: PNG, mimetype: 'image/png', name, size: PNG.length },
      })
      track('media', doc.id)
      return doc
    },

    /** Deletes everything created through the kit. Safe to call twice. */
    async cleanup() {
      const payload = await getTestPayload()
      const items = created.splice(0)
      for (const kind of DELETE_ORDER) {
        for (const { id } of items.filter((item) => item.kind === kind).reverse()) {
          await payload.delete({ collection: kind, id, trash: false } as never).catch(() => undefined)
        }
      }
    },
  }
}

/** `createSeed()` plus an `afterAll` hook that cleans up. Call inside or outside `describe`. */
export function setupSeed(): SeedKit {
  const seed = createSeed()
  afterAll(() => seed.cleanup())
  return seed
}
