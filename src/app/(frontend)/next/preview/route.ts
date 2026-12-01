import configPromise from '@payload-config'
import { cookies, draftMode } from 'next/headers'
import { redirect } from 'next/navigation'
import { NextRequest } from 'next/server'
import { getPayload, type PayloadRequest } from 'payload'
import { getSafeRedirect } from 'payload/shared'

import { isInstalledTheme, THEME_PREVIEW_COOKIE } from '@/themes/resolve'

export async function GET(req: NextRequest): Promise<Response> {
  const { searchParams } = new URL(req.url)
  const path = searchParams.get('path')
  const previewSecret = searchParams.get('previewSecret')

  if (!process.env.PREVIEW_SECRET || previewSecret !== process.env.PREVIEW_SECRET) {
    return new Response('You are not allowed to preview this page', { status: 403 })
  }

  if (!path) {
    return new Response('Insufficient search params', { status: 404 })
  }

  const safePath = getSafeRedirect({ fallbackTo: '', redirectTo: path })

  if (!safePath) {
    return new Response('This endpoint can only be used for relative previews', { status: 500 })
  }

  const payload = await getPayload({ config: configPromise })

  let user

  try {
    const authResult = await payload.auth({
      headers: req.headers,
      req: req as unknown as PayloadRequest,
    })
    user = authResult.user
  } catch (error) {
    payload.logger.error({ err: error }, 'Error verifying token for live preview')
    return new Response('You are not allowed to preview this page', { status: 403 })
  }

  const draft = await draftMode()
  const cookieStore = await cookies()

  if (!user) {
    draft.disable()
    cookieStore.delete(THEME_PREVIEW_COOKIE)
    return new Response('You are not allowed to preview this page', { status: 403 })
  }

  // `?theme=<slug>` previews another installed theme. The cookie only matters while draft mode is
  // on (see getActiveTheme); a request without a valid `theme` clears any earlier override.
  const theme = searchParams.get('theme')
  if (theme && isInstalledTheme(theme)) {
    cookieStore.set(THEME_PREVIEW_COOKIE, theme, { httpOnly: true, path: '/', sameSite: 'lax' })
  } else {
    cookieStore.delete(THEME_PREVIEW_COOKIE)
  }

  draft.enable()
  redirect(safePath)
}
