import React from 'react'

import { ITP_PATHS } from './paths'

/**
 * The boxed "ITP" mark for the admin navigation (the left part of the lockup, cropped by the
 * viewBox). Uses `currentColor` so it follows the light and dark admin themes.
 */
export function Icon() {
  return (
    <svg
      aria-label="ITP"
      fill="currentColor"
      role="img"
      style={{ height: 'auto', width: '100%' }}
      viewBox="-4 -4 360 262"
      xmlns="http://www.w3.org/2000/svg"
    >
      {ITP_PATHS.map((d, index) => (
        <path d={d} key={index} />
      ))}
    </svg>
  )
}
