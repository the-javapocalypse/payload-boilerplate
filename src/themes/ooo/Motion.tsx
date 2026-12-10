'use client'

import { useEffect } from 'react'

/** Scroll distance (px) after which the masthead condenses and turns solid. */
export const SCROLL_THRESHOLD = 24
/** How far (px) a `[data-magnetic]` element follows the pointer at most. */
export const MAGNETIC_PULL = 6

function motionAllowed(): boolean {
  const root = document.documentElement
  if (root.dataset.hoverAnimations === 'off' || root.dataset.animationLevel === 'none') return false
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches
}

/**
 * The OOO theme's only client-side motion code (everything else is CSS). Renders nothing.
 *
 * 1. Sets `data-scrolled="true|false"` on the masthead (`[data-ooo-header]`) so CSS can fade in its
 *    backdrop and condense it. One passive scroll listener, throttled to animation frames.
 * 2. Magnetic hover: `[data-magnetic]` elements get `--mx` / `--my` (px) while a fine pointer moves
 *    over them; CSS turns them into a `translate`. Off for touch, reduced motion, animation level
 *    "none" and the Customize "hover micro-animations" switch.
 *
 * Server and first client render are identical (nothing is rendered), so there is no hydration
 * mismatch, and the page is complete without JavaScript.
 */
export function OooMotion() {
  useEffect(() => {
    const header = document.querySelector<HTMLElement>('[data-ooo-header]')
    let frame = 0

    const update = () => {
      frame = 0
      if (header) header.dataset.scrolled = window.scrollY > SCROLL_THRESHOLD ? 'true' : 'false'
    }
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update)
    }

    let active: HTMLElement | null = null
    const release = () => {
      if (!active) return
      active.style.removeProperty('--mx')
      active.style.removeProperty('--my')
      active = null
    }
    const onPointerMove = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-magnetic]') : null
      if (target !== active) release()
      if (!target || !motionAllowed()) return
      active = target
      const rect = target.getBoundingClientRect()
      const x = (event.clientX - (rect.left + rect.width / 2)) / Math.max(rect.width / 2, 1)
      const y = (event.clientY - (rect.top + rect.height / 2)) / Math.max(rect.height / 2, 1)
      target.style.setProperty('--mx', `${(x * MAGNETIC_PULL).toFixed(2)}px`)
      target.style.setProperty('--my', `${(y * MAGNETIC_PULL).toFixed(2)}px`)
    }

    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    document.addEventListener('pointermove', onPointerMove, { passive: true })
    document.addEventListener('pointerleave', release)
    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      document.removeEventListener('pointermove', onPointerMove)
      document.removeEventListener('pointerleave', release)
      release()
    }
  }, [])

  return null
}
