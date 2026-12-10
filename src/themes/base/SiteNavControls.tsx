'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import React, { useRef } from 'react'

function isCurrent(href: string, pathname: string, searchParams: URLSearchParams): boolean {
  let url: URL
  try {
    url = new URL(href, 'http://local.test')
  } catch {
    return false
  }

  if (url.pathname !== pathname) return false
  if ([...url.searchParams.keys()].length === 0) {
    return pathname !== '/' || !(searchParams.get('category') || searchParams.get('tag'))
  }

  for (const [key, value] of url.searchParams) {
    if (searchParams.get(key) !== value) return false
  }

  return true
}

export function MenuAnchor({
  children,
  className,
  href,
  newTab,
}: {
  children: React.ReactNode
  className?: string
  href: string
  newTab?: boolean
}) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const current = isCurrent(href, pathname, searchParams)

  return (
    <a
      aria-current={current ? 'page' : undefined}
      className={className}
      href={href}
      rel={newTab ? 'noreferrer' : undefined}
      target={newTab ? '_blank' : undefined}
    >
      {children}
    </a>
  )
}

export function NavDropdown({ children, label }: { children: React.ReactNode; label: string }) {
  const ref = useRef<HTMLDetailsElement>(null)

  return (
    <details
      className="nav-dropdown"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !ref.current?.open) return
        event.preventDefault()
        ref.current.open = false
        ref.current.querySelector('summary')?.focus()
      }}
      ref={ref}
    >
      <summary>{label}</summary>
      {children}
    </details>
  )
}
