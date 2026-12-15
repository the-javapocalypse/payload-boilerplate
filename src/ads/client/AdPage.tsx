'use client'

import { usePathname } from 'next/navigation'
import { useEffect } from 'react'

import type { AdPageType, AdsClientConfig, Targeting } from '../types'
import { getAdManager } from './AdManager'

/**
 * Mounted by each public route (never in draft mode). On mount and whenever the path or targeting
 * changes it hands the page to the window's `AdManager`; on unmount it destroys the route's slots.
 */
export function AdPage({
  config,
  pageType,
  targeting,
}: {
  config: AdsClientConfig
  pageType: AdPageType
  targeting: Targeting
}) {
  const pathname = usePathname()
  const targetingKey = JSON.stringify(targeting)

  useEffect(() => {
    const manager = getAdManager(config)
    manager.mount({ pageType, pathname, targeting: JSON.parse(targetingKey) as Targeting })
    return () => manager.unmount()
    // `config` is stable per deploy/settings save; the route identity is path + targeting.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, targetingKey, pageType])

  return null
}
