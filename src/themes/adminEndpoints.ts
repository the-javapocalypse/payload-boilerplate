import type { Endpoint, PayloadRequest } from 'payload'

import { isAdminUser } from '../access'
import { collectFieldDefaults, deepMerge, mergeAppearanceDefaults } from './appearanceMerge'
import { manifests } from './registry.manifests.generated'

const APPEARANCE = 'appearance-settings'

const json = (body: unknown, status = 200) => Response.json(body, { status })

function guard(req: PayloadRequest): Response | null {
  return isAdminUser(req.user) ? null : json({ error: 'Only administrators can manage themes.' }, 403)
}

async function slugFromBody(req: PayloadRequest): Promise<string | null> {
  try {
    const body = (await req.json?.()) as { theme?: unknown } | undefined
    return typeof body?.theme === 'string' && Object.hasOwn(manifests, body.theme) ? body.theme : null
  } catch {
    return null
  }
}

/** Admin-only helpers for Appearance > Themes. */
export const themeAdminEndpoints: Endpoint[] = [
  {
    path: '/themes-admin/activate',
    method: 'post',
    handler: async (req) => {
      const denied = guard(req)
      if (denied) return denied
      const slug = await slugFromBody(req)
      if (!slug) return json({ error: 'Unknown theme.' }, 400)
      await req.payload.updateGlobal({
        slug: 'themes',
        data: { activeTheme: slug as 'base' },
        overrideAccess: false,
        user: req.user,
      })
      return json({ activeTheme: slug as 'base' })
    },
  },
  {
    // Sends the browser through the secret-carrying preview URL on the server, so the preview
    // secret is never in the admin page's HTML. Admin only.
    path: '/themes-admin/preview',
    method: 'get',
    handler: async (req) => {
      const denied = guard(req)
      if (denied) return denied
      const slug = new URL(req.url ?? '', 'http://localhost').searchParams.get('theme')
      if (!slug || !Object.hasOwn(manifests, slug)) return json({ error: 'Unknown theme.' }, 400)
      const params = new URLSearchParams({
        path: '/',
        previewSecret: process.env.PREVIEW_SECRET || '',
        theme: slug,
      })
      return new Response(null, {
        headers: { Location: `/next/preview?${params.toString()}` },
        status: 302,
      })
    },
  },
  {
    path: '/themes-admin/apply-appearance',
    method: 'post',
    handler: async (req) => {
      const denied = guard(req)
      if (denied) return denied
      const slug = await slugFromBody(req)
      if (!slug) return json({ error: 'Unknown theme.' }, 400)
      const recommended = manifests[slug].appearanceDefaults
      if (!recommended) return json({ applied: [] })

      const { payload } = req
      const config = payload.collections[APPEARANCE as keyof typeof payload.collections]?.config
      const schemaDefaults = collectFieldDefaults(config?.fields as never)
      const existing = await payload.find({
        collection: APPEARANCE as never,
        depth: 0,
        limit: 1,
        overrideAccess: true,
      })
      const doc = (existing.docs[0] ?? null) as Record<string, unknown> | null
      const { applied, patch } = mergeAppearanceDefaults(doc ?? {}, recommended, schemaDefaults)
      if (applied.length === 0) return json({ applied })

      if (doc) {
        const { createdAt: _c, id, updatedAt: _u, ...rest } = doc
        await payload.update({
          collection: APPEARANCE as never,
          data: deepMerge(rest, patch) as never,
          id: id as number,
          overrideAccess: true,
        })
      } else {
        await payload.create({ collection: APPEARANCE as never, data: patch as never, overrideAccess: true })
      }
      return json({ applied })
    },
  },
]
