/** Fixtures for the base theme specs (menus, chrome, posts, lexical content). */
import type { ResolvedMenu } from '@extantape/payload-plugin-menu'

import type { Post } from '@/payload-types'
import type { LayoutProps } from '@/themes/contract'

export const link = (
  id: string,
  label: string,
  href: string,
  extra: Record<string, unknown> = {},
) => ({ appearance: 'link', href, icon: null, id, kind: 'link', label, newTab: false, ...extra }) as never

export const emptyMenu: ResolvedMenu = { items: [], topLevelIcons: 'hide' }

export const headerMenu = (icons: ResolvedMenu['topLevelIcons'] = 'hide'): ResolvedMenu => ({
  items: [
    link('l1', 'Home', '/', { icon: '🏠' }),
    link('l2', 'Join', '/join', { appearance: 'button' }),
    link('l3', 'External', 'https://example.com', { newTab: true }),
    {
      id: 'd1',
      icon: null,
      items: [
        { icon: null, id: 'h1', kind: 'heading', label: 'Section' },
        link('l4', 'Inner', '/inner'),
      ],
      kind: 'dropdown',
      label: 'More',
    },
  ] as never,
  topLevelIcons: icons,
})

export const chrome = (over: Partial<LayoutProps> = {}): Omit<LayoutProps, 'children'> => ({
  adminPath: '/admin',
  footerMenu: emptyMenu,
  footerText: '',
  headerMenu: emptyMenu,
  language: 'en',
  logo: null,
  showAdminLink: false,
  showTaglineInHeader: false,
  siteTitle: 'My Site',
  tagline: '',
  ...over,
})

export const text = (value: string) => ({ detail: 0, format: 0, mode: 'normal', style: '', text: value, type: 'text', version: 1 })
export const paragraph = (...children: unknown[]) => ({
  children,
  direction: 'ltr',
  format: '',
  indent: 0,
  type: 'paragraph',
  version: 1,
})
export const lexical = (...blocks: unknown[]): NonNullable<Post['content']> =>
  ({ root: { children: blocks, direction: 'ltr', format: '', indent: 0, type: 'root', version: 1 } }) as never

export const post = (over: Record<string, unknown> = {}): Post =>
  ({
    categories: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    id: 1,
    publishedAt: '2026-03-05T12:00:00.000Z',
    slug: 'hello',
    title: 'Hello',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...over,
  }) as never

export const settings = { dateFormat: 'iso', timezone: 'UTC' } as never
