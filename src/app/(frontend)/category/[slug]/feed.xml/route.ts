import { getPayload } from 'payload'

import { findCategoryTree } from '@/frontend/data/archives'
import { buildFeed, FEED_HEADERS } from '@/frontend/data/seo'
import config from '@/payload.config'

export const dynamic = 'force-dynamic'

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }): Promise<Response> {
  const { slug } = await context.params
  const payload = await getPayload({ config })
  const tree = await findCategoryTree(payload, decodeURIComponent(slug))
  if (!tree) return new Response('Not found', { status: 404 })
  const xml = await buildFeed(payload, {
    category: { ids: tree.ids, name: tree.category.name, slug: tree.category.slug },
  })
  return new Response(xml, { headers: FEED_HEADERS })
}
