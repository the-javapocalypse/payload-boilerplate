'use client'

import { Button, toast } from '@payloadcms/ui'
import { useRouter } from 'next/navigation'
import React, { useState } from 'react'

type Props = {
  active: boolean
  hasAppearanceDefaults: boolean
  name: string
  slug: string
}

async function post(path: string, theme: string): Promise<Response> {
  return fetch(`/api/themes-admin/${path}`, {
    body: JSON.stringify({ theme }),
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
  })
}

export function ThemeActions({ active, hasAppearanceDefaults, name, slug }: Props) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  const run = async (path: 'activate' | 'apply-appearance') => {
    setBusy(true)
    try {
      const res = await post(path, slug)
      const body = (await res.json().catch(() => ({}))) as { applied?: string[]; error?: string }
      if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`)
      if (path === 'activate') toast.success(`${name} is now the active theme.`)
      else toast.success(body.applied?.length ? `Applied ${body.applied.length} appearance settings.` : 'Nothing to apply: your settings are already customised.')
      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Something went wrong.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="themes-card__actions">
      <Button
        buttonStyle="secondary"
        el="anchor"
        newTab
        size="small"
        url={`/api/themes-admin/preview?theme=${encodeURIComponent(slug)}`}
      >
        Live Preview
      </Button>
      {!active && (
        <Button buttonStyle="primary" disabled={busy} onClick={() => run('activate')} size="small">
          Activate
        </Button>
      )}
      {hasAppearanceDefaults && (
        <Button buttonStyle="subtle" disabled={busy} onClick={() => run('apply-appearance')} size="small">
          Apply recommended appearance
        </Button>
      )}
    </div>
  )
}
