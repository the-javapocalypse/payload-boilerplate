import { cookies } from 'next/headers'
import type { Payload } from 'payload'
import React from 'react'

import { getCurrentUser } from '@/frontend/data/currentUser'

import { AdminBarClient } from './AdminBarClient'

export type AdminBarUser = { id: number | string; name: string }

/**
 * The signed-in user for the front-end admin bar, or null. Anonymous visitors (no Payload auth cookie)
 * never reach `payload.auth`, so their render does no extra work and their HTML is unchanged.
 */
export async function getAdminBarUser(payload: Payload): Promise<AdminBarUser | null> {
  const store = await cookies()
  if (!store.has(`${payload.config.cookiePrefix}-token`)) return null
  try {
    const user = await getCurrentUser()
    if (!user) return null
    const name = typeof user.displayName === 'string' && user.displayName.trim() ? user.displayName : user.email
    return { id: user.id, name }
  } catch {
    return null
  }
}

/** Core-owned slim top bar for signed-in users. Mounted by the root layout, outside the theme. Hidden in draft/preview mode. */
export function AdminBar(props: { adminPath: string; siteTitle: string; user: AdminBarUser }) {
  return <AdminBarClient adminPath={props.adminPath} siteTitle={props.siteTitle} userName={props.user.name} />
}
