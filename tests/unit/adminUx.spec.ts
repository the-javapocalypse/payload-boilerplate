import { describe, expect, it } from 'vitest'

import { groupRank, NAV_GROUP_ORDER, sortForNav } from '@/admin/navigation'
import { parseQuickDraft, textToLexical } from '@/admin/dashboard/quickDraft'
import { adminEditUrl, editTargetFor } from '@/frontend/adminBarTarget'

describe('nav ordering', () => {
  it('sorts groups in the WordPress order, unknown groups before Users', () => {
    const items = [
      { admin: { group: 'Settings' }, slug: 'redirects' },
      { admin: { group: 'Users' }, slug: 'users' },
      { admin: { group: 'Mystery' }, slug: 'blocks' },
      { admin: { group: 'Posts' }, slug: 'tags' },
      { admin: { group: 'Posts' }, slug: 'posts' },
      { admin: { group: 'Comments' }, slug: 'comments' },
    ]
    const sorted = sortForNav(items, [{ group: 'Posts', slug: 'posts' }, { group: 'Posts', slug: 'tags' }]).map((i) => i.slug)
    expect(sorted).toEqual(['posts', 'tags', 'comments', 'blocks', 'users', 'redirects'])
    expect(NAV_GROUP_ORDER[0]).toBe('Posts')
    expect(groupRank('Settings')).toBe(NAV_GROUP_ORDER.length - 1)
  })
})

describe('quick draft helpers', () => {
  it('turns blank-line separated text into paragraphs', () => {
    const doc = textToLexical('One\r\n\r\nTwo\n\n\n  Three  ')
    expect(doc.root.children.map((p) => p.children[0].text)).toEqual(['One', 'Two', 'Three'])
  })

  it('parses the form', () => {
    expect(parseQuickDraft(new FormData())).toBeNull()
    const form = new FormData()
    form.set('body', 'Hello')
    expect(parseQuickDraft(form)).toEqual({ body: 'Hello', title: 'Untitled' })
    form.set('title', ' My post ')
    expect(parseQuickDraft(form)?.title).toBe('My post')
  })
})

describe('admin bar edit target', () => {
  it('maps public paths to documents', () => {
    expect(editTargetFor('/')).toBeNull()
    expect(editTargetFor('/posts/hello')).toEqual({ collection: 'posts', slug: 'hello' })
    expect(editTargetFor('/about/team')).toEqual({ collection: 'pages', slug: 'team' })
    expect(editTargetFor('/blog/page/2')).toEqual({ collection: 'pages', slug: 'blog' })
    expect(editTargetFor('/category/news')).toBeNull()
    expect(editTargetFor('/search')).toBeNull()
    expect(editTargetFor('/posts')).toBeNull()
  })

  it('builds the admin URL', () => {
    expect(adminEditUrl('/admin', 'posts', 7)).toBe('/admin/collections/posts/7')
  })
})
