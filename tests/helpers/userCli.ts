/**
 * Run with tsx in its own process (Playwright's loader cannot import the Payload config):
 *   tsx tests/helpers/userCli.ts create|delete|sweep|sweep-empty <iso-since>
 * Only the dedicated e2e user is ever created or deleted.
 */
import 'dotenv/config'
import { getPayload, type Where } from 'payload'
import config from '../../src/payload.config'

import { testUser } from './testUser'

async function main() {
  const action = process.argv[2]
  const payload = await getPayload({ config })

  async function findBoth(collection: 'pages' | 'posts', where: Where) {
    const byId = new Map<number, Record<string, unknown> & { id: number }>()
    for (const draft of [true, false]) {
      const res = await payload.find({
        collection,
        depth: 0,
        draft,
        limit: 1000,
        overrideAccess: true,
        pagination: false,
        trash: true,
        where,
      })
      for (const d of res.docs as unknown as (Record<string, unknown> & { id: number })[]) byId.set(d.id, d)
    }
    return [...byId.values()]
  }

  if (action === 'sweep-empty') {
    // Hard-delete untouched drafts (no title AND no slug) that opening "create new" autosaved,
    // created at/after the given ISO timestamp. Id 6 is a real pre-existing user draft: never touched.
    const since = process.argv[3]
    if (!since || Number.isNaN(Date.parse(since))) throw new Error('usage: sweep-empty <iso-since>')
    const PROTECTED_IDS = new Set([6])
    for (const collection of ['posts', 'pages'] as const) {
      const docs = await findBoth(collection, { createdAt: { greater_than_equal: since } })
      for (const doc of docs as unknown as { id: number; title?: string; slug?: string }[]) {
        if (PROTECTED_IDS.has(doc.id) || doc.title || doc.slug) continue
        await payload.delete({ collection, id: doc.id, overrideAccess: true, trash: true })
      }
    }
    process.exit(0)
  }

  if (action === 'sweep') {
    // Hard-delete every disposable doc whose slug starts with `e2e-` (pages and posts), including
    // trashed ones. Payload's delete is permanent (trash only widens the match), and it removes the
    // doc's versions. Children go first so no page is ever deleted out from under a child.
    for (const collection of ['pages', 'posts'] as const) {
      const where = { slug: { like: 'e2e-' } }
      // Query both the draft (versions) and the main table: a doc with no version row is invisible
      // to `draft: true`, and a draft-only doc is invisible to `draft: false`.
      const found = { docs: await findBoth(collection, where) }
      const docs = found.docs.filter((d) => String(d.slug).startsWith('e2e-')) as unknown as {
        id: number
        parent?: number | { id: number } | null
      }[]
      const isChild = (d: (typeof docs)[number]) => d.parent != null
      for (const doc of [...docs.filter(isChild), ...docs.filter((d) => !isChild(d))]) {
        await payload.delete({ collection, id: doc.id, overrideAccess: true, trash: true })
      }
    }
    process.exit(0)
  }

  if (action === 'sweep-forms') {
    // Public-form leftovers: comments posted by e2e specs (marker bodies, or on e2e- posts), e2e- forms
    // with their submissions (these count toward the 5-per-10-minutes rate limit), e2e- patterns and
    // e2e- redirects. Seeded content is never matched.
    const del = async (collection: 'comments' | 'forms' | 'tags' | 'form-submissions' | 'reusable-blocks' | 'redirects', where: Where) => {
      const res = await payload.find({ collection, depth: 0, limit: 1000, overrideAccess: true, pagination: false, where })
      for (const d of res.docs) await payload.delete({ collection, id: d.id, overrideAccess: true })
    }
    const e2ePosts = await payload.find({
      collection: 'posts', depth: 0, draft: false, limit: 1000, overrideAccess: true, pagination: false, trash: true,
      where: { slug: { like: 'e2e-' } },
    })
    const postIds = e2ePosts.docs.map((d) => d.id)
    await del('comments', { body: { like: 'e2e-comment-' } })
    if (postIds.length) await del('comments', { post: { in: postIds } })
    const forms = await payload.find({ collection: 'forms', depth: 0, limit: 1000, overrideAccess: true, pagination: false, where: { title: { like: 'e2e-' } } })
    for (const f of forms.docs) {
      await del('form-submissions', { form: { equals: f.id } })
      await payload.delete({ collection: 'forms', id: f.id, overrideAccess: true })
    }
    await del('tags', { slug: { like: 'e2e-' } })
    await del('reusable-blocks', { title: { like: 'e2e-' } })
    await del('redirects', { 'from': { like: 'e2e-' } })
    process.exit(0)
  }

  if (action !== 'create' && action !== 'delete') throw new Error('usage: create|delete')
  await payload.delete({
    collection: 'users',
    where: { email: { equals: testUser.email } },
  })
  if (action === 'create') {
    await payload.create({ collection: 'users', data: { ...testUser, role: 'administrator' } })
  }
  process.exit(0)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
