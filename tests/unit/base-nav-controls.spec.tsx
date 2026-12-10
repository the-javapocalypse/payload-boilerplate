// @vitest-environment jsdom
import '../helpers/nextMocks'

import { beforeEach, describe, expect, it } from 'vitest'

import { MenuAnchor, NavDropdown } from '@/themes/base/SiteNavControls'

import { fireEvent, renderClient, screen } from '../helpers/client'
import { resetNextMocks, setPathname, setSearchParams } from '../helpers/nextMocks'

beforeEach(resetNextMocks)

const anchor = (href: string, extra: { newTab?: boolean; className?: string } = {}) => {
  renderClient(<MenuAnchor href={href} {...extra}>Link</MenuAnchor>)
  return screen.getByText('Link')
}

describe('MenuAnchor', () => {
  it('marks the link for the current pathname with aria-current', () => {
    setPathname('/about')
    expect(anchor('/about').getAttribute('aria-current')).toBe('page')
  })

  it('does not mark other paths', () => {
    setPathname('/about')
    expect(anchor('/contact').hasAttribute('aria-current')).toBe(false)
  })

  it('home is not current on a category/tag filtered home', () => {
    setPathname('/')
    expect(anchor('/').getAttribute('aria-current')).toBe('page')
  })

  it.each(['category', 'tag'])('home is not current with ?%s=', (key) => {
    setPathname('/')
    setSearchParams({ [key]: 'x' })
    expect(anchor('/').hasAttribute('aria-current')).toBe(false)
  })

  it('a non-home path stays current regardless of query', () => {
    setPathname('/blog')
    setSearchParams({ category: 'x' })
    expect(anchor('/blog').getAttribute('aria-current')).toBe('page')
  })

  it('matches href query params against search params', () => {
    setPathname('/')
    setSearchParams({ category: 'news' })
    expect(anchor('/?category=news').getAttribute('aria-current')).toBe('page')
  })

  it('does not match a different query value', () => {
    setPathname('/')
    setSearchParams({ category: 'other' })
    expect(anchor('/?category=news').hasAttribute('aria-current')).toBe(false)
  })

  it('treats an unparseable href as not current', () => {
    setPathname('/')
    expect(anchor('http://[bad').hasAttribute('aria-current')).toBe(false)
  })

  it('adds new tab attributes and class', () => {
    const a = anchor('https://x.test', { className: 'nav-button', newTab: true })
    expect(a.getAttribute('target')).toBe('_blank')
    expect(a.getAttribute('rel')).toBe('noreferrer')
    expect(a.className).toBe('nav-button')
  })

  it('omits target/rel by default', () => {
    const a = anchor('/x')
    expect(a.hasAttribute('target')).toBe(false)
    expect(a.hasAttribute('rel')).toBe(false)
  })
})

describe('NavDropdown', () => {
  const setup = () => {
    const { container } = renderClient(
      <NavDropdown label="More">
        <ul><li><span>A</span></li></ul>
      </NavDropdown>,
    )
    return container.querySelector('details')!
  }

  it('renders a closed details with its summary label', () => {
    const details = setup()
    expect(details.open).toBe(false)
    expect(details.querySelector('summary')?.textContent).toBe('More')
  })

  it('closes on Escape and returns focus to the summary', () => {
    const details = setup()
    details.open = true
    const evt = fireEvent.keyDown(screen.getByText('A'), { key: 'Escape' })
    expect(evt).toBe(false) // default prevented
    expect(details.open).toBe(false)
    expect(document.activeElement).toBe(details.querySelector('summary'))
  })

  it('ignores Escape while closed and other keys while open', () => {
    const details = setup()
    expect(fireEvent.keyDown(details, { key: 'Escape' })).toBe(true)
    details.open = true
    fireEvent.keyDown(details, { key: 'a' })
    expect(details.open).toBe(true)
  })
})
