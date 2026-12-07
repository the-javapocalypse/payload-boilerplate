import { renderToStaticMarkup } from 'react-dom/server'
import { getPayload, Payload } from 'payload'
import React from 'react'
import config from '@/payload.config'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { ReusableView } from '@/themes/base/blocks/ReusableBlock'
import { EmbedView } from '@/themes/base/blocks/Embed'
import { baseBlocks } from '@/themes/base/blocks'
import { loadReusablePattern } from '@/utilities/reusable'
import type { ResolvedBlockRenderers } from '@/themes/contract'

let payload: Payload
const created = { patterns: [] as (number | string)[], posts: [] as (number | string)[], users: [] as (number | string)[] }

const users = new Map<string, Awaited<ReturnType<typeof createUser>>>()

async function makeUser(role: 'administrator' | 'editor' | 'author') {
  const cached = users.get(role)
  if (cached) return cached
  const user = await createUser(role)
  users.set(role, user)
  return user
}

async function createUser(role: 'administrator' | 'editor' | 'author') {
  const user = await payload.create({
    collection: 'users',
    data: { email: `blocks-${role}@example.test`, password: 'pw-blocks-test-1', role },
  })
  created.users.push(user.id)
  return { ...user, collection: 'users' as const }
}

describe('extra blocks', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  afterAll(async () => {
    for (const id of created.posts) await payload.delete({ collection: 'posts', id }).catch(() => undefined)
    for (const id of created.patterns) await payload.delete({ collection: 'reusable-blocks', id }).catch(() => undefined)
    for (const id of created.users) await payload.delete({ collection: 'users', id }).catch(() => undefined)
  })

  it('lets an administrator, but not an editor, set custom HTML', async () => {
    const admin = await makeUser('administrator')
    const editor = await makeUser('editor')

    const post = await payload.create({
      collection: 'posts',
      data: {
        _status: 'draft',
        layout: [{ blockType: 'html', code: '<b>admin</b>' }],
        slug: 'blocks-html-test',
        title: 'Blocks html test',
      },
      draft: true,
      overrideAccess: false,
      user: admin,
    })
    created.posts.push(post.id)
    expect(post.layout?.[0]).toMatchObject({ blockType: 'html', code: '<b>admin</b>' })

    // The editor cannot change existing code...
    const edited = await payload.update({
      collection: 'posts',
      data: {
        layout: [{ blockType: 'html', code: '<script>alert(1)</script>', id: post.layout?.[0]?.id }],
      },
      depth: 0,
      draft: true,
      id: post.id,
      overrideAccess: false,
      user: editor,
    })
    const stored = edited.layout?.[0] as { code?: string } | undefined
    expect(stored?.code).toBe('<b>admin</b>')

    // ...nor add a new html block with content.
    const added = await payload.update({
      collection: 'posts',
      data: {
        layout: [
          { blockType: 'html', code: '<b>admin</b>', id: post.layout?.[0]?.id },
          { blockType: 'html', code: '<script>alert(2)</script>' },
        ],
      },
      depth: 0,
      draft: true,
      id: post.id,
      overrideAccess: false,
      user: editor,
    })
    const codes = (added.layout ?? []).map((block) => (block as { code?: string | null }).code ?? null)
    expect(codes.join('')).not.toContain('alert(2)')
  })

  it('renders a referenced synced pattern and falls back when it is gone', async () => {
    const editor = await makeUser('editor')
    const pattern = await payload.create({
      collection: 'reusable-blocks',
      data: {
        _status: 'published',
        layout: [{ blockType: 'callout', text: 'Shared body text', title: 'Shared title' }],
        title: 'int synced pattern',
      },
      overrideAccess: false,
      user: editor,
    })
    created.patterns.push(pattern.id)

    const ok = await loadReusablePattern(payload, pattern.id, { draft: false })
    expect(ok.status).toBe('ok')
    const html = renderToStaticMarkup(
      React.createElement(ReusableView, {
        blocks: baseBlocks as ResolvedBlockRenderers,
        depth: 0,
        isDraft: false,
        result: ok,
      }),
    )
    expect(html).toContain('Shared title')
    expect(html).toContain('Shared body text')

    // Authors can insert (read) but not manage patterns.
    const author = await makeUser('author')
    await expect(
      payload.create({
        collection: 'reusable-blocks',
        data: { layout: [], title: 'nope' },
        overrideAccess: false,
        user: author,
      }),
    ).rejects.toThrow()
    const readable = await payload.findByID({
      collection: 'reusable-blocks',
      id: pattern.id,
      overrideAccess: false,
      user: author,
    })
    expect(readable.id).toBe(pattern.id)

    await payload.delete({ collection: 'reusable-blocks', id: pattern.id })
    const gone = await loadReusablePattern(payload, pattern.id, { draft: false })
    expect(gone).toEqual({ status: 'missing' })
    expect(
      renderToStaticMarkup(
        React.createElement(ReusableView, {
          blocks: baseBlocks as ResolvedBlockRenderers,
          depth: 0,
          isDraft: false,
          result: gone,
        }),
      ),
    ).toBe('')
  })

  it('hides unpublished patterns from the public path and stops at the depth limit', async () => {
    const editor = await makeUser('editor')
    const draft = await payload.create({
      collection: 'reusable-blocks',
      data: { _status: 'draft', layout: [{ blockType: 'callout', title: 'Draft only' }], title: 'int draft pattern' },
      draft: true,
      overrideAccess: false,
      user: editor,
    })
    created.patterns.push(draft.id)
    expect((await loadReusablePattern(payload, draft.id, { draft: false })).status).toBe('missing')
    expect((await loadReusablePattern(payload, draft.id, { draft: true })).status).toBe('ok')

    const result = await loadReusablePattern(payload, draft.id, { draft: true })
    const html = renderToStaticMarkup(
      React.createElement(ReusableView, {
        blocks: baseBlocks as ResolvedBlockRenderers,
        depth: 2,
        isDraft: false,
        result,
      }),
    )
    expect(html).toBe('')
  })

  it('renders embeds as a sandboxed lazy iframe or a link card', () => {
    const iframe = renderToStaticMarkup(
      React.createElement(EmbedView, {
        aspect: '16:9',
        embed: {
          height: null,
          kind: 'iframe',
          providerName: 'YouTube',
          src: 'https://www.youtube-nocookie.com/embed/a',
          title: 'A video',
        },
      }),
    )
    expect(iframe).toContain('loading="lazy"')
    expect(iframe).toContain('title="A video"')
    expect(iframe).toContain('sandbox="')
    const card = renderToStaticMarkup(
      React.createElement(EmbedView, {
        embed: { kind: 'link', providerName: null, title: 'evil.com', url: 'https://evil.com/' },
      }),
    )
    expect(card).not.toContain('<iframe')
    expect(card).toContain('href="https://evil.com/"')
  })
})
