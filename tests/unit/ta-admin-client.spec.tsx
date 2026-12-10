// @vitest-environment jsdom
import '../helpers/nextMocks'

import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const live = vi.hoisted(() => ({ isLivePreviewing: false, setIsLivePreviewing: vi.fn() }))
const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }))

vi.mock('@payloadcms/ui', () => ({
  Button: ({
    buttonStyle,
    children,
    disabled,
    el,
    newTab,
    onClick,
    url,
  }: {
    buttonStyle?: string
    children: React.ReactNode
    disabled?: boolean
    el?: string
    newTab?: boolean
    onClick?: () => void
    url?: string
  }) =>
    el === 'anchor' ? (
      <a data-style={buttonStyle} href={url} target={newTab ? '_blank' : undefined}>
        {children}
      </a>
    ) : (
      <button data-style={buttonStyle} disabled={disabled} onClick={onClick} type="button">
        {children}
      </button>
    ),
  toast,
  useLivePreviewContext: () => live,
}))

import { LivePreviewAlwaysOn } from '@/admin/preview/LivePreviewAlwaysOn'
import { ThemeActions } from '@/admin/themes/ThemeActions'

import { nextSpies, resetNextMocks } from '../helpers/nextMocks'
import { act, fireEvent, renderClient, screen, waitFor } from '../helpers/client'

beforeEach(() => {
  resetNextMocks()
  live.isLivePreviewing = false
  live.setIsLivePreviewing.mockReset()
  toast.error.mockReset()
  toast.success.mockReset()
})
afterEach(() => vi.unstubAllGlobals())

describe('LivePreviewAlwaysOn', () => {
  it('turns Live Preview back on when a stored "off" is found and hides the toggle', () => {
    const { container } = renderClient(<LivePreviewAlwaysOn />)
    expect(live.setIsLivePreviewing).toHaveBeenCalledExactlyOnceWith(true)
    expect(container.querySelector('style')!.textContent).toBe('#live-preview-toggler{display:none!important}')
  })

  it('does nothing when it is already on', () => {
    live.isLivePreviewing = true
    renderClient(<LivePreviewAlwaysOn />)
    expect(live.setIsLivePreviewing).not.toHaveBeenCalled()
  })
})

function stubFetch(response: { body?: unknown; json?: () => Promise<unknown>; ok: boolean; status?: number }) {
  const fetchMock = vi.fn(async (..._args: unknown[]) => ({
    json: response.json ?? (async () => response.body ?? {}),
    ok: response.ok,
    status: response.status ?? (response.ok ? 200 : 500),
  }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const props = { active: false, hasAppearanceDefaults: true, name: 'OOO', slug: 'ooo' }

describe('ThemeActions', () => {
  it('always offers a live preview link that opens in a new tab', () => {
    renderClient(<ThemeActions {...props} active />)
    const link = screen.getByRole('link', { name: 'Live Preview' })
    expect(link.getAttribute('href')).toBe('/api/themes-admin/preview?theme=ooo')
    expect(link.getAttribute('target')).toBe('_blank')
  })

  it('hides Activate for the active theme and Apply for themes without defaults', () => {
    renderClient(<ThemeActions {...props} active hasAppearanceDefaults={false} />)
    expect(screen.queryByRole('button', { name: 'Activate' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Apply recommended appearance' })).toBeNull()
  })

  it('encodes the slug in the preview url', () => {
    renderClient(<ThemeActions {...props} slug="a b&c" />)
    expect(screen.getByRole('link').getAttribute('href')).toBe('/api/themes-admin/preview?theme=a%20b%26c')
  })

  it('activates a theme: posts the slug, toasts success and refreshes the route', async () => {
    const fetchMock = stubFetch({ body: { activeTheme: 'ooo' }, ok: true })
    renderClient(<ThemeActions {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Activate' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('OOO is now the active theme.'))
    expect(fetchMock).toHaveBeenCalledWith('/api/themes-admin/activate', {
      body: JSON.stringify({ theme: 'ooo' }),
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    })
    expect(nextSpies.router.refresh).toHaveBeenCalledTimes(1)
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('disables the buttons while a request is in flight', async () => {
    let resolve!: (value: unknown) => void
    vi.stubGlobal('fetch', vi.fn(() => new Promise((r) => (resolve = r))))
    renderClient(<ThemeActions {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Activate' }))
    await waitFor(() => expect((screen.getByRole('button', { name: 'Activate' }) as HTMLButtonElement).disabled).toBe(true))
    expect((screen.getByRole('button', { name: 'Apply recommended appearance' }) as HTMLButtonElement).disabled).toBe(true)
    await act(async () => resolve({ json: async () => ({}), ok: true, status: 200 }))
    await waitFor(() => expect((screen.getByRole('button', { name: 'Activate' }) as HTMLButtonElement).disabled).toBe(false))
  })

  it('applies recommended appearance and reports how many settings changed', async () => {
    const fetchMock = stubFetch({ body: { applied: ['a', 'b', 'c'] }, ok: true })
    renderClient(<ThemeActions {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Apply recommended appearance' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Applied 3 appearance settings.'))
    expect(fetchMock.mock.calls[0][0]).toBe('/api/themes-admin/apply-appearance')
    expect(nextSpies.router.refresh).toHaveBeenCalled()
  })

  it('explains when there was nothing to apply', async () => {
    stubFetch({ body: { applied: [] }, ok: true })
    renderClient(<ThemeActions {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Apply recommended appearance' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Nothing to apply: your settings are already customised.'))
  })

  it('shows the server error message and does not refresh', async () => {
    stubFetch({ body: { error: 'Only administrators can manage themes.' }, ok: false, status: 403 })
    renderClient(<ThemeActions {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Activate' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Only administrators can manage themes.'))
    expect(toast.success).not.toHaveBeenCalled()
    expect(nextSpies.router.refresh).not.toHaveBeenCalled()
    expect((screen.getByRole('button', { name: 'Activate' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('falls back to the status code when the error body is not JSON or has no message', async () => {
    stubFetch({ json: async () => Promise.reject(new Error('bad json')), ok: false, status: 502 })
    renderClient(<ThemeActions {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Activate' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Request failed (502)'))
  })

  it('reports network failures and non-Error throws generically', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('offline'))))
    renderClient(<ThemeActions {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Activate' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('offline'))

    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject('boom')))
    fireEvent.click(screen.getByRole('button', { name: 'Activate' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Something went wrong.'))
  })
})
