// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { buildInterstitial } from '@/ads/client/interstitial'

const options = { autoCloseSeconds: 30, logoAlt: 'Logo', logoUrl: '', skipSeconds: 3 } as never

function setup(extra = '<a href="#x" id="inner">ad</a>') {
  document.body.innerHTML = `<button id="before">before</button><div class="code-block" id="wrapper"><div class="customAd">${extra}</div></div>`
  const before = document.getElementById('before') as HTMLElement
  before.focus()
  const wrapper = document.getElementById('wrapper') as HTMLElement
  return { before, content: wrapper.querySelector('.customAd') as HTMLElement, wrapper }
}

const tab = (shiftKey = false) => {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Tab', shiftKey })
  document.dispatchEvent(event)
  return event
}

const handles: Array<{ close: () => void } | null> = []
const open = (content: HTMLElement, opts: unknown = options) => {
  const handle = buildInterstitial(content, opts as never)
  handles.push(handle)
  return handle
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  for (const handle of handles.splice(0)) handle?.close()
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('interstitial focus', () => {
  it('moves focus into the dialog when shown and to Continue once the countdown ends', () => {
    const { content, wrapper } = setup()
    open(content)
    expect(document.activeElement).toBe(wrapper)
    expect(wrapper.getAttribute('tabindex')).toBe('-1')
    vi.advanceTimersByTime(3000)
    const button = wrapper.querySelector('.ads-interstitial-continue')
    expect(button).not.toBeNull()
    expect(document.activeElement).toBe(button)
  })

  it('focuses Continue straight away when there is no countdown', () => {
    const { content, wrapper } = setup()
    open(content, { ...(options as object), skipSeconds: 0 })
    expect(document.activeElement).toBe(wrapper.querySelector('.ads-interstitial-continue'))
  })

  it('traps Tab and Shift+Tab inside the dialog', () => {
    const { content, wrapper } = setup()
    open(content)
    vi.advanceTimersByTime(3000)
    const button = wrapper.querySelector('.ads-interstitial-continue') as HTMLElement
    const link = document.getElementById('inner') as HTMLElement
    // Order inside the wrapper: header button, then the ad link.
    expect(document.activeElement).toBe(button)
    link.focus()
    expect(tab().defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(button)
    expect(tab(true).defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(link)
    // Focus that escaped is pulled back.
    document.getElementById('before')!.focus()
    tab()
    expect(wrapper.contains(document.activeElement)).toBe(true)
    // In the middle, the browser moves focus itself.
    button.focus()
    expect(tab().defaultPrevented).toBe(false)
  })

  it('keeps focus on the dialog when nothing inside is focusable', () => {
    const { content, wrapper } = setup('<p>ad</p>')
    open(content)
    expect(tab().defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(wrapper)
  })

  it('restores focus to the previous element on Escape and on Continue', () => {
    let { before, content, wrapper } = setup()
    open(content)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(document.activeElement).toBe(before)
    expect(wrapper.hasAttribute('tabindex')).toBe(false)

    ;({ before, content, wrapper } = setup())
    open(content, { ...(options as object), skipSeconds: 0 })
    ;(wrapper.querySelector('.ads-interstitial-continue') as HTMLElement).click()
    expect(document.activeElement).toBe(before)
  })
})
