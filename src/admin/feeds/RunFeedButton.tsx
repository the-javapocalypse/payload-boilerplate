'use client'

import { Button, toast, useConfig, useDocumentInfo } from '@payloadcms/ui'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'

type RunSummary = {
  created?: number
  skipped?: number
  failed?: number
  status?: string
  message?: string
}

/** "Run import now" for a saved feed. Calls POST /api/feeds/:id/run and refreshes the read-only lastRun fields. */
export function RunFeedButton() {
  const { id } = useDocumentInfo()
  const { config } = useConfig()
  const router = useRouter()
  const [running, setRunning] = useState(false)
  const inFlight = useRef(false)

  if (!id) return null

  const run = async () => {
    if (inFlight.current) return
    inFlight.current = true
    setRunning(true)
    try {
      const res = await fetch(`${config.serverURL ?? ''}${config.routes.api}/feeds/${id}/run`, {
        method: 'POST',
        credentials: 'include',
      })
      const body = (await res.json().catch(() => ({}))) as RunSummary
      if (res.status === 409) {
        toast.error('An import for this feed is already running. Try again in a moment.')
      } else if (res.status === 403) {
        toast.error('You do not have permission to run imports.')
      } else if (!res.ok || body.status === 'error') {
        toast.error(body.message ? `Import failed: ${body.message}` : 'Import failed.')
      } else {
        toast.success(`Imported ${body.created ?? 0}, skipped ${body.skipped ?? 0}, failed ${body.failed ?? 0}`)
      }
      router.refresh()
    } catch {
      toast.error('Could not reach the server. Check your connection and try again.')
    } finally {
      inFlight.current = false
      setRunning(false)
    }
  }

  return (
    <Button buttonStyle="secondary" size="medium" type="button" disabled={running} onClick={run}>
      {running ? 'Importing…' : 'Run import now'}
    </Button>
  )
}
