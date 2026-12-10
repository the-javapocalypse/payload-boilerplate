import React from 'react'

/**
 * The OOO masthead: three heavy rings, each with a centre dot (`.ooo-mark-dot`), drawn in
 * `currentColor` so it follows the header and footer text colour. The hole between ring and dot is
 * transparent; CSS may tint the dots (over the hero photograph they turn dark). Decorative: the
 * link around it carries the site title as text.
 */
export function Wordmark({ className = 'ooo-wordmark' }: { className?: string }) {
  const centres = [32, 104, 176]
  return (
    <svg aria-hidden="true" className={className} focusable="false" viewBox="0 0 208 64">
      {centres.map((cx) => (
        <g key={cx}>
          <path
            className="ooo-mark-ring"
            d={`M${cx} 0a32 32 0 1 1 0 64a32 32 0 1 1 0-64Zm0 19a13 13 0 1 0 0 26a13 13 0 1 0 0-26Z`}
            fill="currentColor"
            fillRule="evenodd"
          />
          <circle className="ooo-mark-dot" cx={cx} cy="32" fill="transparent" r="13" />
        </g>
      ))}
    </svg>
  )
}
