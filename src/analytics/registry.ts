/**
 * Provider registry: maps `ANALYTICS_PROVIDER` ids to factories. Add a backend by adding a factory here
 * (and to the contract tests). Several ids compose: the first answers queries, all of them collect.
 */
import type { AnalyticsSettings } from './config'
import type { ContentDirectory } from './content'
import { composeProviders } from './providers/composite'
import { createDemoProvider } from './providers/demo'
import { createNoopProvider } from './providers/noop'
import { parsePosthogConfig } from './providers/posthog/config'
import { createPosthogProvider } from './providers/posthog'
import type { AnalyticsProvider } from './types'

export interface ProviderDeps {
  env: Record<string, string | undefined>
  content: ContentDirectory
  logger?: { error: (message: string) => void }
}

export type ProviderFactory = (deps: ProviderDeps) => AnalyticsProvider

export const PROVIDER_FACTORIES: Record<string, ProviderFactory> = {
  demo: (deps) => createDemoProvider({ content: deps.content }),
  posthog: (deps) => createPosthogProvider({ config: parsePosthogConfig(deps.env), logger: deps.logger }),
}

export function createProvider(settings: AnalyticsSettings, deps: ProviderDeps): AnalyticsProvider {
  const ids = settings.providers
  if (!ids.length) return createNoopProvider()
  const unknown = ids.filter((id) => !PROVIDER_FACTORIES[id])
  if (unknown.length) {
    return createNoopProvider(
      `Unknown ANALYTICS_PROVIDER "${unknown.join(', ')}" (expected one of: none, ${Object.keys(PROVIDER_FACTORIES).join(', ')}).`,
    )
  }
  const providers = ids.map((id) => PROVIDER_FACTORIES[id](deps))
  if (providers.length === 1) return providers[0]
  return composeProviders({
    collectors: providers.map((p) => p.collector),
    onCollectorError: (id, error) => deps.logger?.error(`[analytics] collector ${id} failed: ${(error as Error)?.message}`),
    query: providers[0].query,
  })
}
