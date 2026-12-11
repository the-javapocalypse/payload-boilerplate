// @vitest-environment jsdom
import '../helpers/nextMocks'

import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AdminBarClient } from '@/frontend/AdminBarClient'
import { CommentForm } from '@/frontend/comments/CommentForm'
import { ReplyLink } from '@/frontend/comments/ReplyLink'
import { FormClient, type ClientField } from '@/frontend/forms/FormClient'
import { SiteSettingsLivePreview } from '@/frontend/SiteSettingsLivePreview'

import { act, fireEvent, renderClient, screen, waitFor } from '../helpers/client'
import { nextSpies, resetNextMocks, setPathname } from '../helpers/nextMocks'

beforeEach(() => {
  resetNextMocks()
  vi.restoreAllMocks()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const json = (body: unknown, ok = true) => ({ json: async () => body, ok }) as Response

describe('AdminBarClient', () => {
  const bar = () => renderClient(<AdminBarClient adminPath="/admin" siteTitle="Site" userName="Ann" />)

  it('renders the static links and the user name', () => {
    setPathname('/')
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    bar()
    expect(screen.getByRole('navigation', { name: 'Admin bar' })).toBeTruthy()
    expect(screen.getByText('Site').getAttribute('href')).toBe('/admin')
    expect(screen.getByText('Post').getAttribute('href')).toBe('/admin/collections/posts/create')
    expect(screen.getByText('Page').getAttribute('href')).toBe('/admin/collections/pages/create')
    expect(screen.getByText('Customize').getAttribute('href')).toBe('/admin/globals/appearance-settings')
    expect(screen.getByText(/Howdy, Ann/)).toBeTruthy()
    // no document on the home page: nothing is fetched and no Edit link shown
    expect(fetchMock).not.toHaveBeenCalled()
    expect(screen.queryByText(/^Edit /)).toBeNull()
  })

  it('looks up the post for the current path and links to its editor', async () => {
    setPathname('/posts/hello')
    const fetchMock = vi.fn().mockResolvedValue(json({ docs: [{ id: 42 }] }))
    vi.stubGlobal('fetch', fetchMock)
    bar()
    const link = await screen.findByText('Edit Post')
    expect(link.getAttribute('href')).toBe('/admin/collections/posts/42')
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toContain('/api/posts?')
    expect(url).toContain('where%5Bslug%5D%5Bequals%5D=hello')
    expect(url).toContain('draft=true')
    expect(init).toMatchObject({ credentials: 'same-origin' })
  })

  it('labels a page edit link', async () => {
    setPathname('/about')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ docs: [{ id: 'abc' }] })))
    bar()
    expect((await screen.findByText('Edit Page')).getAttribute('href')).toBe('/admin/collections/pages/abc')
  })

  it('shows no edit link when nothing is found, the request fails, or it is not ok', async () => {
    setPathname('/about')
    const fetchMock = vi.fn().mockResolvedValue(json({ docs: [] }))
    vi.stubGlobal('fetch', fetchMock)
    bar()
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(screen.queryByText(/^Edit /)).toBeNull()

    fetchMock.mockResolvedValue(json(null, false))
    bar()
    fetchMock.mockRejectedValue(new Error('offline'))
    bar()
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3))
    expect(screen.queryByText(/^Edit /)).toBeNull()
  })

  it('logs out through the API and reloads the page', async () => {
    setPathname('/')
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload })
    const fetchMock = vi.fn().mockResolvedValue(json({}))
    vi.stubGlobal('fetch', fetchMock)
    bar()
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1))
    expect(fetchMock).toHaveBeenCalledWith('/api/users/logout', { credentials: 'same-origin', method: 'POST' })
  })
})

describe('SiteSettingsLivePreview', () => {
  const post = (data: unknown, extra: Partial<MessageEventInit> = {}) =>
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', { data, origin: window.location.origin, ...extra }),
      )
    })
  const msg = (data: unknown = { siteTitle: 'A' }) => ({ data, globalSlug: 'site-settings', type: 'payload-live-preview' })

  beforeEach(() => {
    vi.useFakeTimers()
  })

  it('renders nothing', () => {
    vi.stubGlobal('fetch', vi.fn())
    const { container } = renderClient(<SiteSettingsLivePreview />)
    expect(container.innerHTML).toBe('')
  })

  it('debounces unsaved values to the preview endpoint, then refreshes the route', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true } as Response)
    vi.stubGlobal('fetch', fetchMock)
    renderClient(<SiteSettingsLivePreview />)
    post(msg({ siteTitle: 'A' }))
    post(msg({ siteTitle: 'AB' }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(299)
    })
    expect(fetchMock).not.toHaveBeenCalled()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2)
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/next/preview-state')
    expect(init).toMatchObject({ body: JSON.stringify({ siteTitle: 'AB' }), credentials: 'same-origin', method: 'POST' })
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' })
    expect(nextSpies.router.refresh).toHaveBeenCalledTimes(1)

    // identical values are not posted again
    post(msg({ siteTitle: 'AB' }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400)
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('ignores foreign origins, other globals, other message types and bad payloads', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true } as Response)
    vi.stubGlobal('fetch', fetchMock)
    renderClient(<SiteSettingsLivePreview />)
    post(msg(), { origin: 'https://evil.test' })
    post({ ...msg(), globalSlug: 'other' })
    post({ ...msg(), type: 'something-else' })
    post(msg(null))
    post(msg('text'))
    post(null)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('does not refresh (and retries on the next change) when the server refuses or the network fails', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: false } as Response).mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ ok: true } as Response)
    vi.stubGlobal('fetch', fetchMock)
    renderClient(<SiteSettingsLivePreview />)
    for (const times of [1, 2, 3]) {
      post(msg({ siteTitle: 'Same' }))
      await act(async () => {
        await vi.advanceTimersByTimeAsync(350)
      })
      expect(fetchMock).toHaveBeenCalledTimes(times)
    }
    expect(nextSpies.router.refresh).toHaveBeenCalledTimes(1)
  })

  it('stops listening and cancels a pending request on unmount', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true } as Response)
    vi.stubGlobal('fetch', fetchMock)
    const { unmount } = renderClient(<SiteSettingsLivePreview />)
    post(msg({ siteTitle: 'Pending' }))
    unmount()
    post(msg({ siteTitle: 'After' }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('aborts the previous request when a newer change fires', async () => {
    const signals: AbortSignal[] = []
    const fetchMock = vi.fn((_url: string, init: RequestInit) => {
      signals.push(init.signal as AbortSignal)
      return new Promise<Response>(() => undefined)
    })
    vi.stubGlobal('fetch', fetchMock)
    renderClient(<SiteSettingsLivePreview />)
    post(msg({ siteTitle: 'one' }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(350)
    })
    post(msg({ siteTitle: 'two' }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(350)
    })
    expect(signals).toHaveLength(2)
    expect(signals[0].aborted).toBe(true)
    expect(signals[1].aborted).toBe(false)
  })
})

describe('ReplyLink', () => {
  it('announces the reply target and scrolls to the form instead of navigating', () => {
    const scroll = vi.fn()
    const respond = document.createElement('div')
    respond.id = 'respond'
    respond.scrollIntoView = scroll
    document.body.append(respond)
    const heard = vi.fn()
    window.addEventListener('comment-reply', heard)
    renderClient(<ReplyLink authorName="Bob" href="/posts/x?replyTo=5#respond" id="5" />)
    const link = screen.getByRole('link', { name: 'Reply to Bob' })
    expect(link.getAttribute('href')).toBe('/posts/x?replyTo=5#respond')
    const notPrevented = fireEvent.click(link)
    expect(notPrevented).toBe(false)
    expect((heard.mock.calls[0][0] as CustomEvent).detail).toEqual({ id: '5', name: 'Bob' })
    expect(scroll).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' })
    window.removeEventListener('comment-reply', heard)
    respond.remove()
  })

  it('works when the form is not on the page', () => {
    renderClient(<ReplyLink authorName="Bob" href="#" id="1" />)
    expect(() => fireEvent.click(screen.getByRole('link'))).not.toThrow()
  })
})

describe('CommentForm', () => {
  const base = { loggedInAs: null, parentId: null, parentName: null, postId: '7', requireNameEmail: true, token: 'tok.en' }
  const ok = { message: 'Thanks. Your comment has been posted.', ok: true, outcome: 'approved' as const }

  it('renders the fields, hidden ids and an inert honeypot', () => {
    renderClient(<CommentForm {...base} action={vi.fn()} />)
    expect((document.querySelector('input[name="postId"]') as HTMLInputElement).value).toBe('7')
    expect((document.querySelector('input[name="token"]') as HTMLInputElement).value).toBe('tok.en')
    expect((document.querySelector('input[name="parent"]') as HTMLInputElement).value).toBe('')
    expect(screen.getByLabelText('Name (required)').hasAttribute('required')).toBe(true)
    expect(screen.getByLabelText(/Email \(required, never shown\)/)).toBeTruthy()
    expect(screen.getByLabelText('Website (optional)')).toBeTruthy()
    const hp = document.querySelector('.comment-hp') as HTMLElement
    expect(hp.getAttribute('aria-hidden')).toBe('true')
    expect(hp.querySelector('input')?.tabIndex).toBe(-1)
    expect(screen.getByRole('button', { name: 'Post comment' })).toBeTruthy()
  })

  it('does not require name/email when the site allows anonymous comments', () => {
    renderClient(<CommentForm {...base} action={vi.fn()} requireNameEmail={false} />)
    expect(screen.getByLabelText('Name').hasAttribute('required')).toBe(false)
    expect(screen.getByLabelText('Email (never shown)').hasAttribute('required')).toBe(false)
  })

  it('hides identity fields for a signed-in commenter', () => {
    renderClient(<CommentForm {...base} action={vi.fn()} loggedInAs="Ann" />)
    expect(screen.getByText('Commenting as Ann.')).toBeTruthy()
    expect(screen.queryByLabelText(/^Name/)).toBeNull()
    expect(screen.queryByLabelText(/^Email/)).toBeNull()
  })

  it('submits the form data to the action and replaces the form with the confirmation', async () => {
    const action = vi.fn().mockResolvedValue(ok)
    renderClient(<CommentForm {...base} action={action} />)
    fireEvent.change(screen.getByLabelText('Comment'), { target: { value: 'Great post' } })
    fireEvent.change(screen.getByLabelText('Name (required)'), { target: { value: 'Ann' } })
    await act(async () => {
      fireEvent.submit(document.querySelector('form') as HTMLFormElement)
    })
    const status = await screen.findByRole('status')
    expect(status.textContent).toBe(ok.message)
    expect(status.id).toBe('respond')
    const [, formData] = action.mock.calls[0] as [unknown, FormData]
    expect(formData.get('body')).toBe('Great post')
    expect(formData.get('name')).toBe('Ann')
    expect(formData.get('postId')).toBe('7')
    expect(formData.get('website_url_confirm')).toBe('')
  })

  it('shows the form message and per-field errors with aria wiring', async () => {
    const action = vi.fn().mockResolvedValue({
      errors: { body: 'Write a comment first.', email: 'Bad email', name: 'Need name', url: 'Bad url' },
      message: 'Please fix the highlighted fields.',
      ok: false,
    })
    renderClient(<CommentForm {...base} action={action} />)
    await act(async () => {
      fireEvent.submit(document.querySelector('form') as HTMLFormElement)
    })
    expect((await screen.findByRole('alert')).textContent).toBe('Please fix the highlighted fields.')
    const body = screen.getByLabelText('Comment')
    expect(body.getAttribute('aria-invalid')).toBe('true')
    expect(body.getAttribute('aria-describedby')).toBe('comment-body-error')
    expect(document.getElementById('comment-body-error')?.textContent).toBe('Write a comment first.')
    expect(document.getElementById('comment-name-error')?.textContent).toBe('Need name')
    expect(document.getElementById('comment-email-error')?.textContent).toBe('Bad email')
    expect(document.getElementById('comment-url-error')?.textContent).toBe('Bad url')
  })

  it('a failure without field errors shows only the message', async () => {
    renderClient(<CommentForm {...base} action={vi.fn().mockResolvedValue({ message: 'Too fast', ok: false })} />)
    await act(async () => {
      fireEvent.submit(document.querySelector('form') as HTMLFormElement)
    })
    expect((await screen.findByRole('alert')).textContent).toBe('Too fast')
    expect(document.querySelector('.comment-field-error')).toBeNull()
  })

  it('disables the button while posting', async () => {
    let resolve: (v: typeof ok) => void = () => undefined
    const action = vi.fn(() => new Promise<typeof ok>((r) => (resolve = r)))
    renderClient(<CommentForm {...base} action={action} />)
    await act(async () => {
      fireEvent.submit(document.querySelector('form') as HTMLFormElement)
    })
    const button = screen.getByRole('button', { name: 'Posting...' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    await act(async () => resolve(ok))
    await screen.findByRole('status')
  })

  it('starts as a reply from ?replyTo and can cancel it', () => {
    renderClient(<CommentForm {...base} action={vi.fn()} parentId="5" parentName="Bob" />)
    expect(screen.getByText(/Replying to Bob\./)).toBeTruthy()
    expect((document.querySelector('input[name="parent"]') as HTMLInputElement).value).toBe('5')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel reply' }))
    expect(screen.queryByText(/Replying to/)).toBeNull()
    expect((document.querySelector('input[name="parent"]') as HTMLInputElement).value).toBe('')
  })

  it('falls back to "a comment" when the parent has no name', () => {
    renderClient(<CommentForm {...base} action={vi.fn()} parentId="5" parentName={null} />)
    expect(screen.getByText(/Replying to a comment\./)).toBeTruthy()
  })

  it('reacts to a reply-link event: sets the parent and focuses the textarea', () => {
    renderClient(<CommentForm {...base} action={vi.fn()} />)
    act(() => {
      window.dispatchEvent(new CustomEvent('comment-reply', { detail: { id: 9, name: 'Cy' } }))
    })
    expect(screen.getByText(/Replying to Cy\./)).toBeTruthy()
    expect((document.querySelector('input[name="parent"]') as HTMLInputElement).value).toBe('9')
    expect(document.activeElement?.id).toBe('comment-body')
  })

  it('stops listening for reply events after unmount', () => {
    const { unmount } = renderClient(<CommentForm {...base} action={vi.fn()} />)
    const spy = vi.spyOn(window, 'removeEventListener')
    unmount()
    expect(spy).toHaveBeenCalledWith('comment-reply', expect.any(Function))
  })
})

describe('FormClient', () => {
  const fields: ClientField[] = [
    { blockType: 'message', node: <em>Read me</em> },
    { blockType: 'text', defaultValue: 'preset', label: 'Name', name: 'name', placeholder: 'Your name', required: true },
    { blockType: 'email', label: 'Email', name: 'email' },
    { blockType: 'number', defaultValue: '3', name: 'qty' },
    { blockType: 'textarea', label: 'Note', name: 'note', placeholder: 'Say hi' },
    { blockType: 'checkbox', defaultValue: true, label: 'Agree', name: 'agree', required: true },
    { blockType: 'select', label: 'Pick', name: 'pick', options: [{ label: 'One', value: 'one' }, { label: null, value: 'two' }] },
    { blockType: 'select', label: 'Other', name: 'other', placeholder: 'Choose...' },
    { blockType: 'text' },
  ]
  const props = { fields, formId: 3, submitLabel: 'Send it', success: <p>All done</p>, token: 't.k' }

  it('renders every field type with ids, defaults, and required markers', () => {
    renderClient(<FormClient {...props} action={vi.fn()} />)
    expect(screen.getByText('Read me').closest('.form-block-message')).toBeTruthy()
    const name = screen.getByLabelText(/Name/) as HTMLInputElement
    expect(name.id).toBe('form-3-name')
    expect(name.defaultValue).toBe('preset')
    expect(name.placeholder).toBe('Your name')
    expect(name.required).toBe(true)
    expect(document.querySelector('.form-block-required')?.textContent).toBe(' (required)')
    const email = screen.getByLabelText('Email') as HTMLInputElement
    expect(email.type).toBe('email')
    expect(email.autocomplete).toBe('email')
    const qty = screen.getByLabelText('qty') as HTMLInputElement
    expect(qty.type).toBe('number')
    expect(qty.step).toBe('any')
    expect(qty.defaultValue).toBe('3')
    expect((screen.getByLabelText('Note') as HTMLTextAreaElement).placeholder).toBe('Say hi')
    const agree = screen.getByLabelText(/Agree/) as HTMLInputElement
    expect(agree.type).toBe('checkbox')
    expect(agree.checked).toBe(true)
    expect(agree.value).toBe('true')
    const pick = screen.getByLabelText('Pick') as HTMLSelectElement
    expect([...pick.options].map((o) => o.textContent)).toEqual(['Select...', 'One', 'two'])
    expect([...(screen.getByLabelText('Other') as HTMLSelectElement).options].map((o) => o.textContent)).toEqual(['Choose...'])
    expect((document.querySelector('input[name="__formId"]') as HTMLInputElement).value).toBe('3')
    expect((document.querySelector('input[name="__token"]') as HTMLInputElement).value).toBe('t.k')
    expect(document.querySelector('.form-block-hp')?.getAttribute('aria-hidden')).toBe('true')
    expect(screen.getByRole('button', { name: 'Send it' })).toBeTruthy()
  })

  it('submits values and shows the success content in place of the form', async () => {
    const action = vi.fn().mockResolvedValue({ ok: true, outcome: 'stored' })
    renderClient(<FormClient {...props} action={action} />)
    fireEvent.change(screen.getByLabelText(/Name/), { target: { value: 'Ann' } })
    await act(async () => {
      fireEvent.submit(document.querySelector('form') as HTMLFormElement)
    })
    expect((await screen.findByRole('status')).textContent).toBe('All done')
    expect(document.querySelector('form')).toBeNull()
    const fd = action.mock.calls[0][1] as FormData
    expect(fd.get('name')).toBe('Ann')
    expect(fd.get('__formId')).toBe('3')
  })

  it('navigates after success when the form is set to redirect', async () => {
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    renderClient(<FormClient {...props} action={vi.fn().mockResolvedValue({ ok: true, redirect: '/thanks' })} />)
    await act(async () => {
      fireEvent.submit(document.querySelector('form') as HTMLFormElement)
    })
    await waitFor(() => expect(assign).toHaveBeenCalledWith('/thanks'))
  })

  it('does not navigate when there is no redirect', async () => {
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    renderClient(<FormClient {...props} action={vi.fn().mockResolvedValue({ ok: true })} />)
    await act(async () => {
      fireEvent.submit(document.querySelector('form') as HTMLFormElement)
    })
    await screen.findByRole('status')
    expect(assign).not.toHaveBeenCalled()
  })

  it('shows the form alert and field errors with aria wiring (text, checkbox)', async () => {
    const action = vi.fn().mockResolvedValue({ errors: { agree: 'Must be checked', name: 'Name is required.' }, message: 'Please fix the highlighted fields.', ok: false })
    renderClient(<FormClient {...props} action={action} />)
    await act(async () => {
      fireEvent.submit(document.querySelector('form') as HTMLFormElement)
    })
    expect((await screen.findByRole('alert')).textContent).toBe('Please fix the highlighted fields.')
    const name = screen.getByLabelText(/Name/)
    expect(name.getAttribute('aria-invalid')).toBe('true')
    expect(name.getAttribute('aria-describedby')).toBe('form-3-name-error')
    expect(document.getElementById('form-3-name-error')?.textContent).toBe('Name is required.')
    expect(document.getElementById('form-3-agree-error')?.textContent).toBe('Must be checked')
    expect(screen.getByLabelText('Email').getAttribute('aria-invalid')).toBeNull()
  })

  it('disables the button while sending', async () => {
    let resolve: (v: { ok: true }) => void = () => undefined
    renderClient(<FormClient {...props} action={() => new Promise((r) => (resolve = r))} />)
    await act(async () => {
      fireEvent.submit(document.querySelector('form') as HTMLFormElement)
    })
    expect((screen.getByRole('button', { name: 'Sending...' }) as HTMLButtonElement).disabled).toBe(true)
    await act(async () => resolve({ ok: true }))
  })
})
