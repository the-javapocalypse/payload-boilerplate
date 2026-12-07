import { unstable_cache } from 'next/cache'

import { linkFallback, resolveEmbedWith, type ResolvedEmbed } from '@/utilities/embed'

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { accept: 'application/json' },
    // Only ever called with an allowlisted provider endpoint (see `resolveEmbedWith`).
    redirect: 'error',
    signal: AbortSignal.timeout(4000),
  })
  if (!response.ok) throw new Error(`oEmbed ${response.status}`)
  return response.json()
}

// unstable_cache does not store a thrown error, so a provider outage is retried on the next request
// instead of being cached as a failure for a day.
const cachedResolve = unstable_cache(
  async (url: string) => resolveEmbedWith(url, fetchJson),
  ['embed-oembed'],
  { revalidate: 86_400, tags: ['embeds'] },
)

/** Server-side oEmbed resolution for the embed block. Never throws; failures become a link card. */
export async function resolveEmbed(url: string | null | undefined): Promise<ResolvedEmbed | null> {
  if (!url) return null
  try {
    return await cachedResolve(url)
  } catch {
    return linkFallback(url)
  }
}
