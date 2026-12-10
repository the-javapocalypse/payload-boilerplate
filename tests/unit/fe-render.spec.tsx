import '../helpers/nextMocks'

import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AdminBar } from '@/frontend/AdminBar'
import { PreviewTools } from '@/frontend/PreviewTools'
import { RenderLayout } from '@/frontend/RenderLayout'
import { adminEditUrl, editTargetFor } from '@/frontend/adminBarTarget'
import { resolveEmbed } from '@/frontend/embed'
import type { BlockProps, ResolvedBlockRenderers } from '@/themes/contract'

import { resetNextMocks } from '../helpers/nextMocks'
import { parseHtml, renderHtml } from '../helpers/render'

beforeEach(resetNextMocks)

describe('editTargetFor', () => {
  it('maps public paths to the document the admin bar edits', () => {
    expect(editTargetFor('/')).toBeNull()
    expect(editTargetFor('/posts/hello-world')).toEqual({ collection: 'posts', slug: 'hello-world' })
    expect(editTargetFor('/posts/a%20b')).toEqual({ collection: 'posts', slug: 'a b' })
    expect(editTargetFor('/posts')).toBeNull()
    expect(editTargetFor('/posts/a/b')).toBeNull()
    for (const path of ['/author/x', '/category/x', '/tag/x', '/search', '/feed.xml', '/sitemap.xml', '/robots.txt', '/page/2', '/admin/x', '/api/x', '/next/x']) {
      expect(editTargetFor(path)).toBeNull()
    }
    expect(editTargetFor('/about')).toEqual({ collection: 'pages', slug: 'about' })
    expect(editTargetFor('/about/team')).toEqual({ collection: 'pages', slug: 'team' })
  })

  it('treats /<page>/page/<n> as the page itself and keeps other "page" segments', () => {
    expect(editTargetFor('/blog/page/3')).toEqual({ collection: 'pages', slug: 'blog' })
    expect(editTargetFor('/about/team/page/2')).toEqual({ collection: 'pages', slug: 'team' })
    expect(editTargetFor('/blog/page/x')).toEqual({ collection: 'pages', slug: 'x' })
    expect(editTargetFor('/a/page')).toEqual({ collection: 'pages', slug: 'page' })
  })

  it('builds the admin edit URL', () => {
    expect(adminEditUrl('/admin', 'posts', 5)).toBe('/admin/collections/posts/5')
  })
})

describe('AdminBar', () => {
  it('renders the bar with the user name and admin links', () => {
    const doc = parseHtml(renderHtml(<AdminBar adminPath="/admin" siteTitle="My Site" user={{ id: 1, name: 'Ann' }} />))
    expect(doc.querySelector('#ooo-admin-bar')?.getAttribute('role')).toBe('navigation')
    expect(doc.querySelector('a[href="/admin"]')?.textContent).toBe('My Site')
    expect(doc.body.textContent).toContain('Howdy, Ann')
    expect(doc.querySelector('a[href="/admin/collections/posts/create"]')).toBeTruthy()
    expect(doc.querySelector('a[href="/admin/globals/appearance-settings"]')).toBeTruthy()
  })
})

describe('PreviewTools', () => {
  it('mounts nothing for a normal request', () => {
    expect(renderHtml(<PreviewTools isDraft={false} />)).toBe('')
  })

  it('refresh defaults to draft mode and can be forced either way', () => {
    // RefreshRouteOnSave renders the live-preview listener, which has no markup; compare via the module tree instead.
    const tree = (el: React.ReactElement) => {
      const out = (el.type as (p: never) => React.ReactElement)(el.props as never)
      return React.Children.toArray((out.props as { children: React.ReactNode }).children)
    }
    expect(tree(<PreviewTools isDraft />)).toHaveLength(1)
    expect(tree(<PreviewTools isDraft={false} />)).toHaveLength(0)
    expect(tree(<PreviewTools isDraft refresh={false} />)).toHaveLength(0)
    expect(tree(<PreviewTools isDraft={false} refresh />)).toHaveLength(1)
    expect(tree(<PreviewTools isDraft={false} visualEditing />)).toHaveLength(1)
    expect(tree(<PreviewTools isDraft visualEditing />)).toHaveLength(2)
  })

  it('points the visual editor at NEXT_PUBLIC_SERVER_URL, else localhost', () => {
    const editor = (el: React.ReactElement) => {
      const out = (el.type as (p: never) => React.ReactElement)(el.props as never)
      const kids = React.Children.toArray((out.props as { children: React.ReactNode }).children) as React.ReactElement<{ draft: boolean; serverURL: string }>[]
      return kids[kids.length - 1]
    }
    vi.stubEnv('NEXT_PUBLIC_SERVER_URL', '')
    expect(editor(<PreviewTools isDraft={false} visualEditing />).props).toMatchObject({ draft: false, serverURL: 'http://localhost:3000' })
    vi.stubEnv('NEXT_PUBLIC_SERVER_URL', 'https://site.test')
    expect(editor(<PreviewTools isDraft visualEditing />).props).toMatchObject({ draft: true, serverURL: 'https://site.test' })
    vi.unstubAllEnvs()
  })
})

describe('RenderLayout', () => {
  const Echo = (props: BlockProps) => (
    <i data-depth={props.depth} data-dropcap={String(props.dropCap)} data-index={props.index} data-path={props.path} data-type={props.block.blockType} />
  )
  const blocks = { divider: Echo, text: Echo } as unknown as ResolvedBlockRenderers

  it('wraps each block in an editor row and drops the cap on the first text block only', () => {
    const layout = [
      { blockType: 'divider', id: 'a' },
      { blockType: 'text', id: 'b' },
      { blockType: 'text', id: 'c' },
    ] as never
    const doc = parseHtml(renderHtml(<RenderLayout blocks={blocks} layout={layout} />))
    const sections = [...doc.querySelectorAll('.layout > section')]
    expect(sections.map((s) => s.className)).toEqual(['block block-divider', 'block block-text', 'block block-text'])
    expect(sections.map((s) => s.querySelector('i')?.getAttribute('data-dropcap'))).toEqual(['false', 'true', 'false'])
    expect(sections.map((s) => s.querySelector('i')?.getAttribute('data-path'))).toEqual(['layout.0', 'layout.1', 'layout.2'])
    // inline-editor markers are emitted at the top level
    expect(doc.querySelector('.layout')?.getAttribute('data-pve-container')).toBe('layout')
    expect(sections.map((x) => x.getAttribute('data-pve-row'))).toEqual(['a', 'b', 'c'])
  })

  it('omits the row id for blocks without one', () => {
    const layout = [{ blockType: 'divider' }, { blockType: 'divider', id: null }, { blockType: 'divider', id: 12 }] as never
    const doc = parseHtml(renderHtml(<RenderLayout blocks={blocks} layout={layout} />))
    expect([...doc.querySelectorAll('.layout > section')].map((s) => s.getAttribute('data-pve-row'))).toEqual([null, null, '12'])
  })

  it('emits no editor markers for nested (synced pattern) layouts and never drops caps', () => {
    const layout = [{ blockType: 'text', id: null }, { blockType: 'text' }] as never
    const doc = parseHtml(renderHtml(<RenderLayout blocks={blocks} depth={1} layout={layout} />))
    expect(doc.querySelector('.layout--nested')).toBeTruthy()
    expect(doc.body.innerHTML).not.toMatch(/data-pve/)
    expect([...doc.querySelectorAll('i')].map((i) => i.getAttribute('data-dropcap'))).toEqual(['false', 'false'])
    expect([...doc.querySelectorAll('i')].map((i) => i.getAttribute('data-depth'))).toEqual(['1', '1'])
  })

  it('renders an empty section when a theme has no renderer for a block type', () => {
    const layout = [{ blockType: 'mystery', id: 'x' }] as never
    const doc = parseHtml(renderHtml(<RenderLayout blocks={blocks} layout={layout} />))
    expect(doc.querySelector('section.block-mystery')?.innerHTML).toBe('')
  })
})

describe('resolveEmbed', () => {
  it('returns null for an empty url and a link card for an unsupported one', async () => {
    expect(await resolveEmbed(null)).toBeNull()
    expect(await resolveEmbed('')).toBeNull()
    const card = await resolveEmbed('https://unknown.example/post')
    expect(card).toMatchObject({ kind: 'link' })
  })

  it('fetches the provider oEmbed endpoint with a safe request and returns the embed', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ html: '<iframe src="https://www.youtube.com/embed/abc"></iframe>', title: 'Clip', type: 'video' }), { status: 200 }),
    )
    try {
      const result = await resolveEmbed('https://www.youtube.com/watch?v=abc')
      expect(result).toMatchObject({ kind: 'iframe' })
      const [url, init] = spy.mock.calls[0]
      expect(String(url)).toMatch(/^https:\/\/www\.youtube\.com\/oembed\?/)
      expect(init).toMatchObject({ headers: { accept: 'application/json' }, redirect: 'error' })
    } finally {
      spy.mockRestore()
    }
  })

  it('falls back to a link card when the provider errors or the request throws', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('no', { status: 500 }))
    try {
      expect(await resolveEmbed('https://vimeo.com/123')).toMatchObject({ kind: 'link' })
      spy.mockRejectedValue(new Error('offline'))
      expect(await resolveEmbed('https://vimeo.com/124')).toMatchObject({ kind: 'link' })
    } finally {
      spy.mockRestore()
    }
  })
})
