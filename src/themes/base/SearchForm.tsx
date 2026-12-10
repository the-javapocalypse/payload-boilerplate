import React from 'react'

/** A plain GET form to `/search`. Works without JavaScript. */
export function SearchForm({
  className = 'search-form',
  id = 'site-search',
  label = 'Search',
  query = '',
}: {
  className?: string
  id?: string
  label?: string
  query?: string
}) {
  return (
    <form action="/search" className={className} method="get" role="search">
      <label className="screen-reader-text" htmlFor={id}>
        {label}
      </label>
      <input defaultValue={query} id={id} name="q" placeholder="Search" type="search" />
      <button data-btn type="submit">Search</button>
    </form>
  )
}
