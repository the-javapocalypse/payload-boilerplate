import type { ProviderStatus } from '../../types'

type Env = Record<string, string | undefined>

export interface PosthogConfig {
  /** Ingestion host, e.g. https://eu.i.posthog.com (no trailing slash). */
  host: string
  /** App/API host for queries, e.g. https://eu.posthog.com. */
  apiHost: string
  /** Project API key (phc_…), for capture. Not a secret, but kept server-side. */
  projectKey: string
  /** Numeric project id, for queries. */
  projectId: string
  /** Personal API key (phx_…) with Query: read. Secret, server only. */
  personalKey: string
}

export const DEFAULT_POSTHOG_HOST = 'https://eu.i.posthog.com'

function cleanUrl(value: string | undefined): string | null {
  if (!value?.trim()) return null
  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    return `${url.origin}${url.pathname.replace(/\/+$/, '')}`
  } catch {
    return null
  }
}

/** PostHog Cloud ingestion hosts (xx.i.posthog.com) answer queries on xx.posthog.com; self-hosted uses one host. */
export function deriveApiHost(host: string): string {
  return host.replace(/^(https?:\/\/)(us|eu)\.i\.posthog\.com/i, '$1$2.posthog.com')
}

export function parsePosthogConfig(env: Env = process.env): PosthogConfig {
  const host = cleanUrl(env.POSTHOG_HOST) ?? DEFAULT_POSTHOG_HOST
  return {
    apiHost: cleanUrl(env.POSTHOG_API_HOST) ?? deriveApiHost(host),
    host,
    personalKey: env.POSTHOG_PERSONAL_API_KEY?.trim() ?? '',
    projectId: /^\d+$/.test(env.POSTHOG_PROJECT_ID?.trim() ?? '') ? env.POSTHOG_PROJECT_ID!.trim() : '',
    projectKey: (env.POSTHOG_PROJECT_API_KEY ?? env.NEXT_PUBLIC_POSTHOG_KEY ?? '').trim(),
  }
}

export const canCapture = (config: PosthogConfig) => Boolean(config.projectKey)
export const canQuery = (config: PosthogConfig) => Boolean(config.projectId && config.personalKey)

export function posthogQueryStatus(config: PosthogConfig): ProviderStatus {
  if (canQuery(config)) return { configured: true }
  const missing = [
    !config.projectId ? 'POSTHOG_PROJECT_ID (numeric project id)' : null,
    !config.personalKey ? 'POSTHOG_PERSONAL_API_KEY (personal API key with "Query: read")' : null,
  ].filter(Boolean)
  return {
    configured: false,
    reason: 'PostHog is selected, but reporting needs a project id and a personal API key.',
    setup: [
      `Set ${missing.join(' and ')} in .env.`,
      'Create the personal key in PostHog: Settings > Personal API keys, scope "Query: read" for this project only.',
      'Restart the server. Details: docs/analytics.md.',
    ],
  }
}
