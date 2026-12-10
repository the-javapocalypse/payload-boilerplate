'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

/**
 * Draft mode only. The Site settings form posts its unsaved values to the preview iframe on every
 * change; send them to the server (debounced) and refresh. Saves are handled by RefreshRouteOnSave.
 */
export function SiteSettingsLivePreview() {
  const router = useRouter()

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let last = ''
    let controller: AbortController | undefined

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      const message = event.data as { data?: unknown; globalSlug?: unknown; type?: unknown } | null
      if (!message || message.type !== 'payload-live-preview' || message.globalSlug !== 'site-settings') return
      if (!message.data || typeof message.data !== 'object') return
      const body = JSON.stringify(message.data)
      if (body === last) return
      clearTimeout(timer)
      timer = setTimeout(async () => {
        controller?.abort()
        controller = new AbortController()
        try {
          const res = await fetch('/next/preview-state', {
            body,
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
            signal: controller.signal,
          })
          if (res.ok) {
            last = body
            router.refresh()
          }
        } catch {
          // aborted or offline: the next change tries again
        }
      }, 300)
    }

    window.addEventListener('message', onMessage)
    return () => {
      window.removeEventListener('message', onMessage)
      clearTimeout(timer)
      controller?.abort()
    }
  }, [router])

  return null
}
