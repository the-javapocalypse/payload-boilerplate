import { redirect } from 'next/navigation'
import type { AdminViewServerProps } from 'payload'

/**
 * Custom admin views are rendered for anyone, unlike Payload's built-in views. Call this first:
 * anonymous visitors go to the login page and come back afterwards.
 */
export function requireAdminUser(props: AdminViewServerProps, returnTo: string) {
  const { req } = props.initPageResult
  if (!req.user) {
    const adminRoute = props.initPageResult.req.payload.config.routes.admin
    redirect(`${adminRoute}/login?redirect=${encodeURIComponent(returnTo)}`)
  }
  return req.user
}
