import type { Endpoint } from 'payload'

import { isAdminOrEditorUser } from '../access'

/**
 * POST /api/feeds/:id/run: runs the import for one feed right now and returns the summary.
 * Admin/editor only. Answers 409 when another run of the same feed is still going.
 */
export const feedRunEndpoint: Endpoint = {
  path: '/:id/run',
  method: 'post',
  handler: async (req) => {
    if (!isAdminOrEditorUser(req.user)) {
      return Response.json({ message: 'Forbidden' }, { status: 403 })
    }
    const id = req.routeParams?.id
    if (typeof id !== 'string' || !id) {
      return Response.json({ message: 'Missing feed id' }, { status: 400 })
    }
    try {
      await req.payload.findByID({ collection: 'feeds', id, depth: 0, overrideAccess: true })
    } catch {
      return Response.json({ message: 'Feed not found' }, { status: 404 })
    }
    const { importFeed } = await import('./importFeed')
    const summary = await importFeed(req.payload, id)
    return Response.json(summary, { status: summary.status === 'running' ? 409 : 200 })
  },
}
