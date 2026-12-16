// @vitest-environment jsdom
import '../helpers/nextMocks'

import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const docInfo = vi.hoisted(() => ({ id: '42' as string | undefined }))
const toastSpy = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))

vi.mock('@payloadcms/ui', () => ({
  Button: ({ children, onClick, disabled }: { children: React.ReactNode; onClick?: () => void; disabled?: boolean }) => (
    <button type="button" onClick={onClick} disabled={disabled}>
      {children}
    </button>
  ),
  toast: toastSpy,
  useConfig: () => ({ config: { serverURL: '', routes: { api: '/api' } } }),
  useDocumentInfo: () => ({ id: docInfo.id }),
}))

import { RunFeedButton } from '@/admin/feeds/RunFeedButton'

import { nextSpies, resetNextMocks } from '../helpers/nextMocks'
import { act, fireEvent, renderClient, screen, waitFor } from '../helpers/client'

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
const button = () => screen.getByRole('button')

beforeEach(() => {
  resetNextMocks()
  docInfo.id = '42'
  toastSpy.success.mockReset()
  toastSpy.error.mockReset()
})

describe('RunFeedButton', () => {
  it('posts with credentials, toasts the summary and refreshes', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { created: 3, skipped: 2, failed: 1, status: 'success' }))
    vi.stubGlobal('fetch', fetchMock)
    renderClient(<RunFeedButton />)
    fireEvent.click(button())
    await waitFor(() => expect(toastSpy.success).toHaveBeenCalledWith('Imported 3, skipped 2, failed 1'))
    expect(fetchMock).toHaveBeenCalledWith('/api/feeds/42/run', { method: 'POST', credentials: 'include' })
    expect(nextSpies.router.refresh).toHaveBeenCalled()
    expect(button().textContent).toBe('Run import now')
  })

  it('explains a 409 already running', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(409, { status: 'running' })))
    renderClient(<RunFeedButton />)
    fireEvent.click(button())
    await waitFor(() => expect(toastSpy.error).toHaveBeenCalledWith(expect.stringMatching(/already running/i)))
  })

  it('explains a 403', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(403, { message: 'Forbidden' })))
    renderClient(<RunFeedButton />)
    fireEvent.click(button())
    await waitFor(() => expect(toastSpy.error).toHaveBeenCalledWith(expect.stringMatching(/permission/i)))
  })

  it('shows the message for an error status and for network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(200, { status: 'error', message: 'Bad XML' })))
    renderClient(<RunFeedButton />)
    fireEvent.click(button())
    await waitFor(() => expect(toastSpy.error).toHaveBeenCalledWith('Import failed: Bad XML'))

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    fireEvent.click(button())
    await waitFor(() => expect(toastSpy.error).toHaveBeenCalledWith(expect.stringMatching(/reach the server/i)))
  })

  it('renders nothing without a document id', () => {
    docInfo.id = undefined
    const { container } = renderClient(<RunFeedButton />)
    expect(container.innerHTML).toBe('')
  })

  it('disables and ignores extra clicks while importing', async () => {
    let resolve!: (r: Response) => void
    const fetchMock = vi.fn().mockReturnValue(new Promise<Response>((r) => (resolve = r)))
    vi.stubGlobal('fetch', fetchMock)
    renderClient(<RunFeedButton />)
    fireEvent.click(button())
    fireEvent.click(button())
    expect(button().textContent).toBe('Importing…')
    expect((button() as HTMLButtonElement).disabled).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await act(async () => resolve(json(200, { created: 0, skipped: 0, failed: 0, status: 'success' })))
    await waitFor(() => expect(button().textContent).toBe('Run import now'))
  })
})
