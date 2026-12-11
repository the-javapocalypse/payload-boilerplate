'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getPayload } from 'payload'

import { isRangePreset } from '@/analytics/range'
import { refreshAnalyticsCache } from '@/analytics/server'
import { canViewAnalytics } from '@/analytics/service'
import config from '@/payload.config'

/** Refresh button: drops cached analytics results (admin/editor only), then reloads the view. */
export async function refreshAnalytics(formData: FormData): Promise<void> {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user) redirect('/admin/login?redirect=%2Fadmin%2Fanalytics')
  const range = formData.get('range')
  const query = isRangePreset(range) ? `?range=${range}` : ''
  if (canViewAnalytics(user)) refreshAnalyticsCache()
  redirect(`/admin/analytics${query}`)
}
