import React from 'react'

import { ITP_PATHS } from './paths'

/**
 * Full ITP Media Group lockup for the admin login screen. It paints with `currentColor`, which
 * Payload sets per theme (dark text on the light admin, light text on the dark admin), so one
 * component covers both modes.
 */
export function Logo() {
  return (
    <svg
      aria-label="ITP Media Group"
      fill="currentColor"
      role="img"
      style={{ height: 'auto', maxWidth: '100%', width: 'min(100%, 320px)' }}
      viewBox="0 0 760 254"
      xmlns="http://www.w3.org/2000/svg"
    >
      {ITP_PATHS.map((d, index) => (
        <path d={d} key={index} />
      ))}
    </svg>
  )
}
