/**
 * Run with tsx in its own process (Playwright's loader cannot import the Payload config):
 *   tsx tests/helpers/userCli.ts create|delete|delete-empty-post <id>
 * Only the dedicated e2e user is ever created or deleted.
 */
import 'dotenv/config'
import { getPayload } from 'payload'
import config from '../../src/payload.config'

import { testUser } from './testUser'

async function main() {
  const action = process.argv[2]
  const payload = await getPayload({ config })

  if (action === 'delete-empty-post') {
    // Opening "create new post" autosaves an empty draft. Remove exactly that doc, and only
    // if it is still untouched (no title, no slug), so real content can never be deleted.
    const id = Number(process.argv[3])
    if (!Number.isInteger(id)) throw new Error('usage: delete-empty-post <id>')
    const doc = await payload.findByID({ collection: 'posts', id, draft: true, depth: 0 })
    if (doc.title || doc.slug) throw new Error(`post ${id} is not empty; refusing to delete`)
    await payload.delete({ collection: 'posts', id })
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
