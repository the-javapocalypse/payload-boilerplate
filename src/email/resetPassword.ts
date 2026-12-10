import type { PayloadRequest } from 'payload'

import { siteConfig } from '@/site.config'

import { resetPasswordEmail } from './templates'

const EXPIRES_MS = 3_600_000

async function siteTitleFor(req: PayloadRequest): Promise<string> {
  try {
    const settings = await req.payload.findGlobal({ slug: 'site-settings', depth: 0 })
    if (typeof settings?.siteTitle === 'string' && settings.siteTitle.trim()) return settings.siteTitle.trim()
  } catch {
    // fall back to the config default
  }
  return siteConfig.name
}

/** Admin reset route: NEXT_PUBLIC_SERVER_URL + admin route + reset route + token. */
export function resetUrlFor(req: PayloadRequest, token: string): string {
  const { admin, routes } = req.payload.config
  const base = (process.env.NEXT_PUBLIC_SERVER_URL || req.payload.config.serverURL || 'http://localhost:3000').replace(/\/+$/, '')
  return `${base}${routes.admin}${admin.routes.reset}/${token}`
}

export async function generateResetEmailHTML(args?: { req?: PayloadRequest; token?: string }): Promise<string> {
  const { req, token } = args ?? {}
  if (!req || !token) return ''
  const email = resetPasswordEmail({
    expiresInMinutes: EXPIRES_MS / 60_000,
    resetUrl: resetUrlFor(req, token),
    siteTitle: await siteTitleFor(req),
  })
  return email.html
}

export async function generateResetEmailSubject(args?: { req?: PayloadRequest }): Promise<string> {
  const req = args?.req
  const title = req ? await siteTitleFor(req) : siteConfig.name
  return `Reset your password for ${title}`
}
