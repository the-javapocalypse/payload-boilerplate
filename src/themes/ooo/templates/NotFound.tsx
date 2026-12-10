import Link from 'next/link'
import React from 'react'

import { SearchForm } from '../../base/SearchForm'
import { ArrowIcon } from '../icons'

/** 404: the page is, fittingly, out of office. */
export function NotFound() {
  return (
    <div className="ooo-notfound">
      <p className="ooo-eyebrow">Error 404</p>
      <h1 className="ooo-page-title">This page is out of office.</h1>
      <p className="ooo-page-dek">It may have moved, or it never existed. Try a search, or start again from the cover.</p>
      <SearchForm className="search-form search-form-page" id="notfound-search" />
      <Link className="ooo-link-arrow" data-link="" href="/">
        Back to the cover <ArrowIcon />
      </Link>
    </div>
  )
}
