import '../helpers/nextMocks'

import { cookies, draftMode, headers } from 'next/headers'
import { notFound, permanentRedirect, redirect } from 'next/navigation'
import { revalidateTag, unstable_cache } from 'next/cache'
import { beforeEach, describe, expect, it } from 'vitest'

import PostsIndexPage from '@/app/(frontend)/page/[n]/page'
import { getAdminBarUser } from '@/frontend/AdminBar'
import { isAdmin } from '@/access'

import {
  cookieWrites,
  expectNotFound,
  expectRedirect,
  nextSpies,
  resetNextMocks,
  setCookies,
  setDraftMode,
  setHeaders,
} from '../helpers/nextMocks'
import { pageProps, parseHtml, renderHtml, renderPage, renderServer, textOf } from '../helpers/render'
import { callRoute, makeRequest } from '../helpers/routes'
import { fakeReq, fakeUser } from '../helpers/users'

beforeEach(resetNextMocks)

describe('next mocks', () => {
  it('controls draft mode, cookies and headers', async () => {
    expect((await draftMode()).isEnabled).toBe(false)
    setDraftMode(true)
    expect((await draftMode()).isEnabled).toBe(true)

    setCookies({ a: '1' })
    const store = await cookies()
    expect(store.get('a')?.value).toBe('1')
    expect(store.has('b')).toBe(false)
    store.set('b', '2')
    expect(cookieWrites()).toEqual([{ name: 'b', value: '2' }])

    setHeaders({ 'X-Forwarded-For': '1.2.3.4' })
    expect((await headers()).get('x-forwarded-for')).toBe('1.2.3.4')

    resetNextMocks()
    expect((await draftMode()).isEnabled).toBe(false)
    expect((await cookies()).has('a')).toBe(false)
  })

  it('makes redirect/notFound throwable and assertable', async () => {
    await expectRedirect(() => redirect('/login'), '/login', { permanent: false })
    await expectRedirect(() => permanentRedirect('/new'), '/new', { permanent: true })
    await expectNotFound(() => notFound())
    expect(nextSpies.redirect).toHaveBeenCalledWith('/login')
  })

  it('passes unstable_cache through and spies on revalidation', async () => {
    const fn = unstable_cache(async (n: number) => n + 1, ['k'], { tags: ['t'] })
    expect(await fn(1)).toBe(2)
    revalidateTag('posts', 'max')
    expect(nextSpies.revalidateTag).toHaveBeenCalledWith('posts', 'max')
  })

  it('lets src code see the mocked cookies', async () => {
    const payload = { config: { cookiePrefix: 'payload' } } as never
    expect(await getAdminBarUser(payload)).toBeNull()
  })
})

describe('server rendering', () => {
  it('renders sync and async server components, including nested async children', async () => {
    const Child = async ({ name }: { name: string }) => <b>{name}</b>
    const Parent = async () => (
      <section>
        <Child name="nested" />
        <p>
          x <Child name="deep" />
        </p>
      </section>
    )
    const html = await renderServer(Parent)
    expect(html).toBe('<section><b>nested</b><p>x <b>deep</b></p></section>')
    expect(renderHtml(<i>hi</i>)).toBe('<i>hi</i>')
  })

  it('parses HTML for assertions', () => {
    const html = renderHtml(
      <ul>
        <li className="a">One</li>
        <li>Two &amp; more</li>
      </ul>,
    )
    expect(parseHtml(html).querySelectorAll('li')).toHaveLength(2)
    expect(textOf(html)).toBe('One Two & more')
  })

  it('calls Next pages with Promise props and asserts redirects/404s', async () => {
    await expectRedirect(renderPage(PostsIndexPage, { params: { n: '1' } }), '/', { permanent: true })
    await expectNotFound(renderPage(PostsIndexPage, { params: { n: 'abc' } }))
    await expectNotFound(PostsIndexPage(pageProps({ params: { n: '0' } }) as never))
  })
})

describe('route + user helpers', () => {
  it('builds NextRequests and calls handlers', async () => {
    const req = makeRequest('/x?y=1', { cookies: { c: 'v' }, headers: { 'x-a': 'b' }, json: { ok: 1 }, method: 'POST' })
    expect(req.nextUrl.searchParams.get('y')).toBe('1')
    expect(req.cookies.get('c')?.value).toBe('v')
    expect(await req.json()).toEqual({ ok: 1 })

    const echo = async (r: Request, ctx: { params: Promise<{ id: string }> }) =>
      Response.json({ id: (await ctx.params).id, method: r.method, a: r.headers.get('x-a') })
    const res = await callRoute(echo as never, '/echo', { headers: { 'x-a': 'b' }, params: { id: '7' } })
    expect(await res.json()).toEqual({ a: 'b', id: '7', method: 'GET' })
  })

  it('provides fake users for access functions', () => {
    expect(isAdmin(fakeReq(fakeUser('administrator')))).toBe(true)
    expect(isAdmin(fakeReq(fakeUser('editor')))).toBe(false)
    expect(isAdmin(fakeReq(null))).toBe(false)
  })
})

