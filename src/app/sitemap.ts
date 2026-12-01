import type { MetadataRoute } from 'next'
import { getPayload } from 'payload'

import { loadSitemap } from '@/frontend/data/seo'
import config from '@/payload.config'

export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const payload = await getPayload({ config })
  return loadSitemap(payload)
}
