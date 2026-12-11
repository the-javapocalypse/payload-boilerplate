'use client'

import { usePathname } from 'next/navigation'
import { useEffect } from 'react'

import type { TrackerConfig } from '../config'
import { getTracker, setTracker } from './bridge'

type Loader = () => Promise<Pick<typeof import('./tracker'), 'createBrowserTracker'>>

const loadTracker: Loader = () => import('./tracker')

declare global {
  interface Window {
    siteAnalytics?: { consent: (granted: boolean) => void }
  }
}

/**
 * Core analytics mount (root layout). Renders nothing; loads the tracker chunk after hydration and
 * records a page view per route. The layout only renders it for anonymous, non-draft visitors.
 */
export function AnalyticsRoot({ config, load = loadTracker }: { config: TrackerConfig; load?: Loader }) {
  const pathname = usePathname()
  const { consent, endpoint, respectDnt } = config

  useEffect(() => {
    let disposed = false
    load()
      .then(({ createBrowserTracker }) => {
        if (disposed) return
        const tracker = createBrowserTracker({ consent, endpoint, respectDnt })
        if (!tracker || tracker.disabled) return
        tracker.pageView(window.location.pathname)
        window.siteAnalytics = { consent: (granted) => tracker.setConsent(granted) }
        setTracker(tracker)
      })
      .catch(() => undefined)
    return () => {
      disposed = true
      getTracker()?.destroy()
      setTracker(null)
      delete window.siteAnalytics
    }
  }, [consent, endpoint, respectDnt, load])

  useEffect(() => {
    getTracker()?.pageView(pathname)
  }, [pathname])

  return null
}
