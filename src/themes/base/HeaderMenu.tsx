'use client'

import { usePathname } from 'next/navigation'
import React, { useCallback, useEffect, useId, useRef, useState } from 'react'

export type MenuToggleStyle = 'icon' | 'icon-label' | 'label'

/**
 * Responsive header menu. Wraps the header navigation and search form.
 *
 * Markup (see docs/themes.md, "Responsive menu"):
 *   <div class="site-menu" data-toggle-style="icon">
 *     <button class="site-menu-toggle" aria-expanded aria-controls>...</button>
 *     <div class="site-menu-panel" id>{nav}{search}</div>
 *   </div>
 *
 * `.site-menu` and `.site-menu-panel` are `display: contents` on desktop, so the nav and search
 * stay direct flex children of `.site-header-inner`: the desktop layout is unchanged. Below a
 * theme's breakpoint (its own `@media` block) the toggle shows and the panel collapses.
 *
 * SSR-safe: the server and the first client render are both "closed"; there is no layout shift.
 * Without JavaScript (`@media (scripting: none)` in the theme CSS) the toggle is hidden and the
 * panel is shown stacked.
 */
export function HeaderMenu({
  children,
  label = 'Menu',
  toggleStyle = 'icon',
}: {
  children: React.ReactNode
  label?: string
  toggleStyle?: MenuToggleStyle
}) {
  // The menu is open for the pathname it was opened on, so navigating closes it without an effect.
  const [openFor, setOpenFor] = useState<null | string>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  const pathname = usePathname() ?? ''
  const open = openFor === pathname

  const close = useCallback((restoreFocus: boolean) => {
    setOpenFor(null)
    if (restoreFocus) toggleRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!open) return

    const onKeyDown = (event: KeyboardEvent) => {
      // A dropdown inside the panel handles its own Escape first (it calls preventDefault).
      if (event.key === 'Escape' && !event.defaultPrevented) close(true)
    }
    const onPointerDown = (event: Event) => {
      if (
        rootRef.current &&
        event.target instanceof Node &&
        !rootRef.current.contains(event.target)
      ) {
        close(false)
      }
    }
    const onResize = () => {
      // The toggle is display:none above the theme's breakpoint.
      if (toggleRef.current && getComputedStyle(toggleRef.current).display === 'none') close(false)
    }

    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('resize', onResize)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('resize', onResize)
    }
  }, [open, close])

  return (
    <div className="site-menu" data-toggle-style={toggleStyle} ref={rootRef}>
      <button
        aria-controls={panelId}
        aria-expanded={open}
        className="site-menu-toggle"
        onClick={() => setOpenFor(open ? null : pathname)}
        ref={toggleRef}
        type="button"
      >
        <span aria-hidden="true" className="site-menu-toggle-icon">
          <span />
          <span />
          <span />
        </span>
        <span className="site-menu-toggle-label">{label}</span>
      </button>
      <div
        className="site-menu-panel"
        id={panelId}
        onClick={(event) => {
          // Links (including same-page query links) close the panel.
          if (event.target instanceof Element && event.target.closest('a[href]')) setOpenFor(null)
        }}
      >
        {children}
      </div>
    </div>
  )
}
