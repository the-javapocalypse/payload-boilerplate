// @vitest-environment jsdom
import '../helpers/nextMocks'

import React from 'react'
import { beforeEach, describe, expect, it } from 'vitest'

import { HeaderMenu } from '@/themes/base/HeaderMenu'

import { nextSpies, resetNextMocks, setPathname } from '../helpers/nextMocks'
import { fireEvent, pointerDown, renderClient, screen } from '../helpers/client'

beforeEach(resetNextMocks)

const menu = () => (
  <>
    <HeaderMenu label="Open menu" toggleStyle="label">
      <nav>
        <a href="#about">About</a>
      </nav>
    </HeaderMenu>
    <p>outside</p>
  </>
)

const toggle = () => screen.getByRole('button', { name: /open menu/i })

describe('HeaderMenu', () => {
  it('renders closed with the label and toggle style', () => {
    const { container } = renderClient(menu())
    expect(toggle().getAttribute('aria-expanded')).toBe('false')
    expect(container.querySelector('.site-menu')?.getAttribute('data-toggle-style')).toBe('label')
    expect(toggle().getAttribute('aria-controls')).toBe(container.querySelector('.site-menu-panel')?.id)
  })

  it('toggles with the button', () => {
    renderClient(menu())
    fireEvent.click(toggle())
    expect(toggle().getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(toggle())
    expect(toggle().getAttribute('aria-expanded')).toBe('false')
  })

  it('closes on Escape and returns focus to the toggle', () => {
    renderClient(menu())
    fireEvent.click(toggle())
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(toggle().getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(toggle())
  })

  it('ignores Escape that a child already handled, and other keys', () => {
    renderClient(menu())
    fireEvent.click(toggle())
    const handled = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Escape' })
    handled.preventDefault()
    document.dispatchEvent(handled)
    fireEvent.keyDown(document, { key: 'a' })
    expect(toggle().getAttribute('aria-expanded')).toBe('true')
  })

  it('closes on an outside pointerdown but not an inside one', () => {
    renderClient(menu())
    fireEvent.click(toggle())
    pointerDown(screen.getByText('About'))
    expect(toggle().getAttribute('aria-expanded')).toBe('true')
    pointerDown(screen.getByText('outside'))
    expect(toggle().getAttribute('aria-expanded')).toBe('false')
  })

  it('closes when a link in the panel is clicked', () => {
    renderClient(menu())
    fireEvent.click(toggle())
    fireEvent.click(screen.getByText('About'))
    expect(toggle().getAttribute('aria-expanded')).toBe('false')
  })

  it('closes when the toggle becomes hidden on resize, and stays open when it is visible', () => {
    renderClient(menu())
    const button = toggle() // grab it first: a display:none button has no accessible name
    fireEvent.click(button)
    fireEvent(window, new Event('resize'))
    expect(button.getAttribute('aria-expanded')).toBe('true')
    button.style.display = 'none'
    fireEvent(window, new Event('resize'))
    expect(button.getAttribute('aria-expanded')).toBe('false')
  })

  it('closes when the pathname changes', () => {
    const { rerender } = renderClient(menu())
    fireEvent.click(toggle())
    setPathname('/elsewhere')
    rerender(menu())
    expect(toggle().getAttribute('aria-expanded')).toBe('false')
    expect(nextSpies.router.push).not.toHaveBeenCalled()
  })
})
