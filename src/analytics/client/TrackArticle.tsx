'use client'

import { useEffect } from 'react'

import type { ArticleMeta } from '../events'
import { withTracker } from './bridge'

/** Core mount on the post route: article view, engaged time and scroll depth for this article. */
export function TrackArticle({ article }: { article: ArticleMeta }) {
  const key = JSON.stringify(article)
  useEffect(() => {
    const meta = JSON.parse(key) as ArticleMeta
    let stop: (() => void) | null = null
    const cancel = withTracker((tracker) => {
      stop = tracker.startArticle(meta)
    })
    return () => {
      cancel()
      stop?.()
    }
  }, [key])
  return null
}
