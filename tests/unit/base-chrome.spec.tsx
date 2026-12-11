import '../helpers/nextMocks'

import { describe, expect, it } from 'vitest'

import { Layout } from '@/themes/base/Layout'
import { Pagination } from '@/themes/base/Pagination'
import { PostNavigation } from '@/themes/base/PostNavigation'
import { SearchForm } from '@/themes/base/SearchForm'
import { SiteNav } from '@/themes/base/SiteNav'

import { chrome, emptyMenu, headerMenu, link } from '../helpers/base'
import { parseHtml, renderHtml, renderServer } from '../helpers/render'

const q = (html: string, sel: string) => parseHtml(html).querySelector(sel)
const qa = (html: string, sel: string) => [...parseHtml(html).querySelectorAll(sel)]

describe('Layout', () => {
  it('renders a minimal chrome: title link, no logo/tagline/menu/footer extras', () => {
    const html = renderHtml(<Layout {...chrome()}><p>body</p></Layout>)
    expect(q(html, '.site-title a')?.getAttribute('href')).toBe('/')
    expect(q(html, '.site-title a')?.textContent).toBe('My Site')
    expect(q(html, '.site-logo')).toBeNull()
    expect(q(html, '.site-tagline')).toBeNull()
    expect(q(html, '.site-menu')).toBeNull()
    expect(q(html, 'main')?.textContent).toBe('body')
    expect(q(html, '.site-footer-inner a')).toBeNull()
    expect(q(html, '.site-footer-inner p')).toBeNull()
  })

  it('shows the logo, tagline, footer text and admin link when configured', () => {
    const html = renderHtml(
      <Layout
        {...chrome({
          footerText: 'Copyright me',
          logo: { alt: 'Logo alt', url: '/l.png' },
          showAdminLink: true,
          showTaglineInHeader: true,
          tagline: 'A tagline',
        })}
      >
        x
      </Layout>,
    )
    const logo = q(html, 'img.site-logo')
    expect(logo?.getAttribute('src')).toBe('/l.png')
    expect(logo?.getAttribute('alt')).toBe('Logo alt')
    expect(q(html, '.site-tagline')?.textContent).toBe('A tagline')
    expect(q(html, '.site-footer-inner p')?.textContent).toBe('Copyright me')
    expect(q(html, '.site-footer-inner a')?.getAttribute('href')).toBe('/admin')
  })

  it('hides the tagline when the toggle is on but the tagline is empty', () => {
    const html = renderHtml(<Layout {...chrome({ showTaglineInHeader: true })}>x</Layout>)
    expect(q(html, '.site-tagline')).toBeNull()
  })

  it('renders the header menu wrapper with nav and search when there are items and search is on', () => {
    const html = renderHtml(
      <Layout {...chrome({ headerMenu: headerMenu() })} showSearch>
        x
      </Layout>,
    )
    expect(q(html, '.site-menu')).not.toBeNull()
    expect(q(html, '.site-menu nav[aria-label="Site"]')).not.toBeNull()
    expect(q(html, '.site-menu form[role="search"]')).not.toBeNull()
  })

  it('renders only the search form when there are no menu items', () => {
    const html = renderHtml(<Layout {...chrome()} showSearch>x</Layout>)
    expect(q(html, '.site-menu form[role="search"]')).not.toBeNull()
    expect(q(html, 'nav[aria-label="Site"]')).toBeNull()
  })

  it('renders the footer menu', () => {
    const html = renderHtml(
      <Layout {...chrome({ footerMenu: { items: [link('f', 'Privacy', '/privacy')], topLevelIcons: 'hide' } })}>x</Layout>,
    )
    expect(q(html, 'footer nav[aria-label="Footer"] a')?.getAttribute('href')).toBe('/privacy')
  })
})

describe('SearchForm', () => {
  it('is a GET form to /search with defaults', () => {
    const html = renderHtml(<SearchForm />)
    const form = q(html, 'form')!
    expect(form.getAttribute('action')).toBe('/search')
    expect(form.getAttribute('method')).toBe('get')
    expect(form.className).toBe('search-form')
    expect(q(html, 'label')?.getAttribute('for')).toBe('site-search')
    expect(q(html, 'input')?.getAttribute('name')).toBe('q')
    expect(q(html, 'input')?.getAttribute('value') ?? '').toBe('')
    expect(q(html, 'button')?.hasAttribute('data-btn')).toBe(true)
  })

  it('honours class, id, label and query', () => {
    const html = renderHtml(<SearchForm className="x" id="my-id" label="Find" query="cats" />)
    expect(q(html, 'form')?.className).toBe('x')
    expect(q(html, 'input')?.id).toBe('my-id')
    expect(q(html, 'label')?.textContent).toBe('Find')
    expect(q(html, 'input')?.getAttribute('value')).toBe('cats')
  })
})

describe('Pagination', () => {
  const pages = (current: number) => [
    { current: current === 1, href: '/', kind: 'page', n: 1 },
    { kind: 'gap' },
    { current: current === 5, href: '/page/5', kind: 'page', n: 5 },
  ]

  it('renders nothing for null or a single page', () => {
    expect(renderHtml(<Pagination pagination={null} />)).toBe('')
    expect(renderHtml(<Pagination pagination={{ next: null, pages: [], prev: null, totalPages: 1 } as never} />)).toBe('')
  })

  it('renders prev/next, current page, gaps and links', () => {
    const html = renderHtml(
      <Pagination pagination={{ next: '/page/6', pages: pages(5), prev: '/page/4', totalPages: 9 } as never} />,
    )
    expect(q(html, 'nav')?.getAttribute('aria-label')).toBe('Pagination')
    expect(q(html, 'a.pagination-prev')?.getAttribute('rel')).toBe('prev')
    expect(q(html, 'a.pagination-prev')?.getAttribute('href')).toBe('/page/4')
    expect(q(html, 'a.pagination-next')?.getAttribute('href')).toBe('/page/6')
    expect(q(html, '.pagination-current')?.getAttribute('aria-current')).toBe('page')
    expect(q(html, '.pagination-current')?.textContent).toBe('Page 5')
    expect(q(html, '.pagination-gap')?.getAttribute('aria-hidden')).toBe('true')
    expect(q(html, '.pagination-pages a')?.getAttribute('href')).toBe('/')
  })

  it('uses empty placeholders when there is no prev or next', () => {
    const html = renderHtml(
      <Pagination pagination={{ next: null, pages: pages(1), prev: null, totalPages: 2 } as never} />,
    )
    expect(q(html, 'a.pagination-prev')).toBeNull()
    expect(q(html, 'a.pagination-next')).toBeNull()
    expect(qa(html, 'nav > span')).toHaveLength(2)
  })
})

describe('PostNavigation', () => {
  it('renders nothing without neighbours', () => {
    expect(renderHtml(<PostNavigation />)).toBe('')
    expect(renderHtml(<PostNavigation adjacent={{ next: null, previous: null }} />)).toBe('')
  })

  it('renders both links with rel and data hooks', () => {
    const html = renderHtml(
      <PostNavigation adjacent={{ next: { href: '/posts/n', title: 'Newer' }, previous: { href: '/posts/p', title: 'Older' } }} />,
    )
    expect(q(html, 'nav')?.getAttribute('aria-label')).toBe('Post navigation')
    const prev = q(html, 'a.post-navigation-prev')!
    expect(prev.getAttribute('rel')).toBe('prev')
    expect(prev.hasAttribute('data-link')).toBe(true)
    expect(prev.getAttribute('href')).toBe('/posts/p')
    expect(prev.textContent).toContain('Older')
    expect(q(html, 'a.post-navigation-next')?.getAttribute('rel')).toBe('next')
  })

  it('renders the neighbour cover as a decorative lazy image with the Customize hook', () => {
    const html = renderHtml(
      <PostNavigation
        adjacent={{
          next: { href: '/n', image: { alt: 'N', height: 512, url: '/n.jpg', width: 768 }, title: 'N' },
          previous: { href: '/p', image: null, title: 'P' },
        }}
      />,
    )
    const img = q(html, 'a.post-navigation-next .post-navigation-media img')!
    expect(img.getAttribute('src')).toBe('/n.jpg')
    expect(img.getAttribute('alt')).toBe('')
    expect(img.getAttribute('loading')).toBe('lazy')
    expect(img.hasAttribute('data-img')).toBe(true)
    expect(q(html, 'a.post-navigation-prev .post-navigation-media')).toBeNull()
  })

  it('omits an empty slot', () => {
    const html = renderHtml(<PostNavigation adjacent={{ next: null, previous: { href: '/p', title: 'P' } }} />)
    expect(q(html, '.post-navigation-prev')).not.toBeNull()
    expect(q(html, '.post-navigation-next')).toBeNull()
    const html2 = renderHtml(<PostNavigation adjacent={{ next: { href: '/n', title: 'N' }, previous: null }} />)
    expect(q(html2, '.post-navigation-prev')).toBeNull()
    expect(q(html2, '.post-navigation-next')).not.toBeNull()
  })
})

describe('SiteNav header', () => {
  const render = (icons: 'hide' | 'show' | 'mobile') =>
    renderHtml(<SiteNav items={headerMenu(icons).items} label="Site" topLevelIcons={icons} variant="header" />)

  it('renders nothing for no items', () => {
    expect(renderHtml(<SiteNav items={[]} label="Site" topLevelIcons="hide" variant="header" />)).toBe('')
    expect(renderHtml(<SiteNav items={emptyMenu.items} label="Footer" topLevelIcons="hide" variant="footer" />)).toBe('')
  })

  it('renders links, button appearance, new-tab rel/target and no icon when hidden', () => {
    const html = render('hide')
    expect(q(html, 'nav')?.getAttribute('aria-label')).toBe('Site')
    expect(q(html, 'nav')?.className).toBe('site-nav')
    expect(q(html, 'a[href="/join"]')?.className).toBe('nav-button')
    const ext = q(html, 'a[href="https://example.com"]')!
    expect(ext.getAttribute('target')).toBe('_blank')
    expect(ext.getAttribute('rel')).toBe('noreferrer')
    expect(q(html, 'a[href="/"]')?.textContent).toBe('Home')
    expect(q(html, '.nav-icon')).toBeNull()
  })

  it('shows icons in show and mobile modes', () => {
    const shown = render('show')
    expect(q(shown, '.nav-icon')?.className).toBe('nav-icon')
    expect(q(shown, '.nav-icon')?.getAttribute('aria-hidden')).toBe('true')
    expect(q(shown, 'a[href="/"] span:not(.nav-icon)')?.textContent).toBe('Home')
    const mobile = render('mobile')
    expect(q(mobile, '.nav-icon')?.className).toBe('nav-icon nav-icon-mobile')
    expect(q(mobile, '.nav-label')?.textContent).toBe('Home')
  })

  it('renders dropdowns with headings and links', () => {
    const html = render('hide')
    expect(q(html, 'details.nav-dropdown summary')?.textContent).toBe('More')
    expect(q(html, 'li.nav-dropdown-heading')?.textContent).toBe('Section')
    expect(q(html, 'details a[href="/inner"]')?.textContent).toBe('Inner')
  })
})

describe('SiteNav footer', () => {
  it('renders top-level links as a list and dropdowns as columns with group titles', () => {
    const items = [
      link('a', 'About', '/about', { icon: '*', newTab: true }),
      {
        icon: null,
        id: 'c1',
        items: [
          link('x0', 'First', '/first'),
          { icon: null, id: 'g1', kind: 'heading', label: 'Group A' },
          link('x1', 'One', '/one'),
          { icon: null, id: 'g2', kind: 'heading', label: 'Empty group' },
          { icon: null, id: 'g3', kind: 'heading', label: 'Group C' },
          link('x2', 'Two', '/two', { newTab: true }),
        ],
        kind: 'dropdown',
        label: 'Col',
      },
    ] as never
    const html = renderHtml(<SiteNav items={items} label="Footer" topLevelIcons="show" variant="footer" />)
    expect(q(html, 'nav')?.className).toBe('site-footer-nav')
    expect(q(html, '.site-footer-links a[href="/about"]')?.getAttribute('target')).toBe('_blank')
    expect(q(html, '.site-footer-links .nav-icon')).not.toBeNull()
    expect(q(html, '.footer-column-title')?.textContent).toBe('Col')
    expect(qa(html, '.footer-group-title').map((n) => n.textContent)).toEqual(['Group A', 'Empty group', 'Group C'])
    expect(q(html, '.footer-column a[href="/first"]')).not.toBeNull()
    expect(q(html, '.footer-column a[href="/two"]')?.getAttribute('rel')).toBe('noreferrer')
  })

  it('omits the links list or the columns when absent', () => {
    const onlyLinks = renderHtml(
      <SiteNav items={[link('a', 'A', '/a')]} label="Footer" topLevelIcons="hide" variant="footer" />,
    )
    expect(q(onlyLinks, '.footer-columns')).toBeNull()
    const onlyCols = renderHtml(
      <SiteNav
        items={[{ icon: null, id: 'c', items: [link('b', 'B', '/b')], kind: 'dropdown', label: 'C' }] as never}
        label="Footer"
        topLevelIcons="hide"
        variant="footer"
      />,
    )
    expect(q(onlyCols, '.site-footer-links')).toBeNull()
    expect(q(onlyCols, '.footer-group-title')).toBeNull()
  })

  it('renders server-side through renderServer too', async () => {
    const html = await renderServer(Layout, { ...chrome(), children: 'c' })
    expect(html).toContain('site-header')
  })
})
