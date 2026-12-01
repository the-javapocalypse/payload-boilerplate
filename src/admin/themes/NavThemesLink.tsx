import Link from 'next/link'
import React from 'react'

/** Appearance > Themes entry in the admin nav (the view lives at /admin/themes). */
export function NavThemesLink() {
  return (
    <div className="themes-nav">
      <Link className="nav__link" href="/admin/themes">
        <span className="nav__link-label">Appearance › Themes</span>
      </Link>
    </div>
  )
}
