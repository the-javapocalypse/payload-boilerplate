// @vitest-environment jsdom
import '../helpers/nextMocks'

import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MAGNETIC_PULL, OooMotion, SCROLL_THRESHOLD } from '@/themes/ooo/Motion'

import { act, fireEvent, renderClient } from '../helpers/client'

let media: Record<string, boolean> = {}
let frames: FrameRequestCallback[] = []

beforeEach(() => {
  media = { '(hover: hover) and (pointer: fine)': true, '(prefers-reduced-motion: reduce)': false }
  frames = []
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: Boolean(media[query]), media: query }))
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  delete document.documentElement.dataset.hoverAnimations
  delete document.documentElement.dataset.animationLevel
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 0, writable: true })
})
afterEach(() => vi.unstubAllGlobals())

function page() {
  return renderClient(
    <>
      <header data-ooo-header="" />
      <button data-magnetic="" type="button">
        <span id="inner">Go</span>
      </button>
      <p id="plain">plain</p>
      <OooMotion />
    </>,
  )
}

function flush() {
  const pending = frames
  frames = []
  for (const cb of pending) cb(0)
}

function move(target: Element, x: number, y: number) {
  fireEvent(target, Object.assign(new Event('pointermove', { bubbles: true }), { clientX: x, clientY: y }))
}

describe('OooMotion', () => {
  it('renders nothing and marks the header as not scrolled on mount', () => {
    const { container } = page()
    expect(container.querySelector('header')!.getAttribute('data-scrolled')).toBe('false')
    expect(container.querySelectorAll('body *, div > *').length).toBeGreaterThan(0)
  })

  it('toggles data-scrolled past the threshold, throttled to one frame', () => {
    const { container } = page()
    const header = container.querySelector('header')!
    window.scrollY = SCROLL_THRESHOLD + 1
    fireEvent.scroll(window)
    fireEvent.scroll(window)
    expect(frames).toHaveLength(1)
    act(flush)
    expect(header.getAttribute('data-scrolled')).toBe('true')
    window.scrollY = 0
    fireEvent.scroll(window)
    act(flush)
    expect(header.getAttribute('data-scrolled')).toBe('false')
  })

  it('pulls a magnetic element towards a fine pointer and releases it', () => {
    const { container } = page()
    const button = container.querySelector('button')!
    button.getBoundingClientRect = () => ({ height: 40, left: 0, top: 0, width: 40 }) as DOMRect
    move(container.querySelector('#inner')!, 40, 20)
    expect(button.style.getPropertyValue('--mx')).toBe(`${MAGNETIC_PULL.toFixed(2)}px`)
    expect(button.style.getPropertyValue('--my')).toBe('0.00px')
    move(container.querySelector('#plain')!, 0, 0)
    expect(button.style.getPropertyValue('--mx')).toBe('')
    move(button, 0, 0)
    fireEvent(document, new Event('pointerleave'))
    expect(button.style.getPropertyValue('--my')).toBe('')
  })

  it('stays still for touch, reduced motion, animation level none and hover animations off', () => {
    const { container } = page()
    const button = container.querySelector('button')!
    const tryMove = () => {
      move(button, 30, 30)
      return button.style.getPropertyValue('--mx')
    }
    media['(hover: hover) and (pointer: fine)'] = false
    expect(tryMove()).toBe('')
    media['(hover: hover) and (pointer: fine)'] = true
    media['(prefers-reduced-motion: reduce)'] = true
    expect(tryMove()).toBe('')
    media['(prefers-reduced-motion: reduce)'] = false
    document.documentElement.dataset.animationLevel = 'none'
    expect(tryMove()).toBe('')
    document.documentElement.dataset.animationLevel = 'medium'
    document.documentElement.dataset.hoverAnimations = 'off'
    expect(tryMove()).toBe('')
  })

  it('removes its listeners on unmount and works without a header', () => {
    const { unmount } = renderClient(<OooMotion />)
    window.scrollY = 100
    fireEvent.scroll(window)
    expect(frames).toHaveLength(1)
    act(flush)
    unmount()
    fireEvent.scroll(window)
    expect(frames).toHaveLength(0)
    expect(window.cancelAnimationFrame).not.toHaveBeenCalled()
    const second = renderClient(<OooMotion />)
    fireEvent.scroll(window)
    second.unmount()
    expect(window.cancelAnimationFrame).toHaveBeenCalled()
  })
})
