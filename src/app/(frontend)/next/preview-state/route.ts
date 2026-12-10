import configPromise from '@payload-config'
import { draftMode } from 'next/headers'
import { NextRequest } from 'next/server'
import { getPayload, type PayloadRequest } from 'payload'

import { isAdminUser } from '@/access'
import { csrfOrigins } from '@/utilities/security'
import { sanitizeOverride, setOverride } from '@/utilities/siteSettingsPreview'

const MAX_BODY_BYTES = 64 * 1024

/**
 * Receives unsaved Site settings from the admin live preview. Only administrators (who may edit the
 * global) in draft mode, from an allowed Origin. Nothing is written to the database.
 */
export async function POST(req: NextRequest): Promise<Response> {
  const origin = req.headers.get('origin')
  const allowed = new Set([req.nextUrl.origin, ...csrfOrigins()])
  if (!origin || !allowed.has(origin)) return new Response('Forbidden', { status: 403 })

  if (!(await draftMode()).isEnabled) return new Response('Forbidden', { status: 403 })

  const length = Number(req.headers.get('content-length') ?? 0)
  if (length > MAX_BODY_BYTES) return new Response('Too large', { status: 413 })

  const payload = await getPayload({ config: configPromise })
  let user
  try {
    user = (await payload.auth({ headers: req.headers, req: req as unknown as PayloadRequest })).user
  } catch {
    return new Response('Forbidden', { status: 403 })
  }
  if (!user || !isAdminUser(user)) return new Response('Forbidden', { status: 403 })

  const text = await req.text()
  if (text.length > MAX_BODY_BYTES) return new Response('Too large', { status: 413 })
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return new Response('Bad request', { status: 400 })
  }

  setOverride(user.id, sanitizeOverride(body))
  return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
}
