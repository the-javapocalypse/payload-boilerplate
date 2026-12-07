import { unstable_cache } from 'next/cache'
import { getPayload } from 'payload'

import config from '@/payload.config'
import { pagePathFromDoc } from '@/utilities/pages'
import { buildRedirectMap, type RedirectMap, type StoredRedirect } from '@/utilities/redirects'
import { REDIRECTS_TAG } from '@/utilities/slugRedirects'

export const dynamic = 'force-dynamic'

/** The whole redirect table as a `from -> {to, status}` map. Cached; the redirects hooks clear the tag. */
const loadRedirectMap = unstable_cache(
  async (): Promise<RedirectMap> => {
    const payload = await getPayload({ config })
    const found = await payload.find({
      collection: 'redirects',
      depth: 1,
      limit: 0,
      overrideAccess: true,
      pagination: false,
    })
    return buildRedirectMap(found.docs as unknown as StoredRedirect[], (reference) => {
      const doc = reference.value
      if (!doc || typeof doc !== 'object') return null
      const record = doc as { _status?: string; slug?: string | null }
      if (record._status !== 'published') return null
      if (reference.relationTo === 'posts') return record.slug ? `/posts/${record.slug}` : null
      return pagePathFromDoc(record as Parameters<typeof pagePathFromDoc>[0])
    })
  },
  ['redirect-map'],
  { revalidate: 60, tags: [REDIRECTS_TAG] },
)

/** Read by src/proxy.ts. Public on purpose: it only reveals where public URLs redirect to. */
export async function GET(): Promise<Response> {
  return Response.json(await loadRedirectMap(), { headers: { 'Cache-Control': 'no-store' } })
}
