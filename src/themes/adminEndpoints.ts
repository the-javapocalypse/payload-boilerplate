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
    // Sends the browser to the preview route with the chosen theme. Admin only.
    path: '/themes-admin/preview',
    method: 'get',
    handler: async (req) => {
      const denied = guard(req)
      if (denied) return denied
      const slug = new URL(req.url ?? '', 'http://localhost').searchParams.get('theme')
      if (!slug || !Object.hasOwn(manifests, slug)) return json({ error: 'Unknown theme.' }, 400)
      const params = new URLSearchParams({
        path: '/',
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
      // The theme plugin registers Appearance as a global (`useStandaloneCollection` still makes a global).
      const config = payload.globals.config.find((global) => global.slug === APPEARANCE)
      const schemaDefaults = collectFieldDefaults(config?.fields as never)
      const doc = (await payload.findGlobal({
        depth: 0,
        overrideAccess: true,
        slug: APPEARANCE as never,
      })) as unknown as Record<string, unknown>
      const { applied, patch } = mergeAppearanceDefaults(doc ?? {}, recommended, schemaDefaults)
      if (applied.length === 0) return json({ applied })

      const { createdAt: _c, id: _id, updatedAt: _u, globalType: _g, ...rest } = doc ?? {}
      await payload.updateGlobal({
        data: deepMerge(rest, patch) as never,
        overrideAccess: true,
        slug: APPEARANCE as never,
      })
      return json({ applied })
    },
  },
]
