import React from 'react'

/** Hairline icons drawn in `currentColor` (decorative: always `aria-hidden`). */
type IconProps = { className?: string }

export function ArrowIcon({ className = 'ooo-icon ooo-icon-arrow' }: IconProps) {
  return (
    <svg aria-hidden="true" className={className} fill="none" focusable="false" viewBox="0 0 24 24">
      <path d="M4 12h15.5M13.5 6l6 6-6 6" stroke="currentColor" strokeLinecap="square" strokeWidth="1.25" />
    </svg>
  )
}

export function ArrowDownIcon({ className = 'ooo-icon ooo-icon-down' }: IconProps) {
  return (
    <svg aria-hidden="true" className={className} fill="none" focusable="false" viewBox="0 0 24 24">
      <path d="M12 3.5v16M6 13.5l6 6 6-6" stroke="currentColor" strokeLinecap="square" strokeWidth="1.25" />
    </svg>
  )
}

export function SearchIcon({ className = 'ooo-icon ooo-icon-search' }: IconProps) {
  return (
    <svg aria-hidden="true" className={className} fill="none" focusable="false" viewBox="0 0 24 24">
      <circle cx="10.5" cy="10.5" r="6.75" stroke="currentColor" strokeWidth="1.25" />
      <path d="M15.5 15.5 21 21" stroke="currentColor" strokeLinecap="square" strokeWidth="1.25" />
    </svg>
  )
}

export function SparkleIcon({ className = 'ooo-icon ooo-icon-sparkle' }: IconProps) {
  return (
    <svg aria-hidden="true" className={className} focusable="false" viewBox="0 0 24 24">
      <path
        d="M12 1.5c.5 5.6 4.9 10 10.5 10.5-5.6.5-10 4.9-10.5 10.5C11.5 16.9 7.1 12.5 1.5 12 7.1 11.5 11.5 7.1 12 1.5Z"
        fill="currentColor"
      />
    </svg>
  )
}
