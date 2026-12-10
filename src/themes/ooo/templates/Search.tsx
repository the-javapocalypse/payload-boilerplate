import React from 'react'

import { formatDate } from '@/utilities/formatDate'

import { Pagination } from '../../base/Pagination'
import { SearchForm } from '../../base/SearchForm'
import type { SearchTemplateProps } from '../../contract'

/** Search results as the same short cards, without images (results mix posts and pages). */
export function Search({ pagination, query, results, settings, totalResults }: SearchTemplateProps) {
  return (
    <div className="index ooo-archive archive-search">
      <div className="ooo-archive-header">
        <p className="ooo-kicker">Search</p>
        <h1 className="archive-title">{query ? `Results for “${query}”` : 'Search'}</h1>
        {query ? (
          <p className="ooo-excerpt">{totalResults === 1 ? '1 result' : `${totalResults} results`}</p>
        ) : null}
      </div>
      <SearchForm className="search-form search-form-page" id="search-page-input" query={query} />
      {query ? (
        results.length ? (
          <section aria-label="Results" className="ooo-grid">
            {results.map((result) => {
              const date = result.type === 'post' ? formatDate(result.date, settings) : null
              return (
                <a className="ooo-card ooo-card--text" data-card href={result.href} key={result.id}>
                  <p className="ooo-kicker">{result.type === 'page' ? 'Page' : 'Post'}</p>
                  <h2>{result.protected ? `Protected: ${result.title}` : result.title}</h2>
                  {result.excerpt ? <p className="ooo-excerpt">{result.excerpt}</p> : null}
                  {date ? (
                    <p className="ooo-byline">
                      <time dateTime={result.date ?? undefined}>{date}</time>
                    </p>
                  ) : null}
                </a>
              )
            })}
          </section>
        ) : (
          <p className="ooo-excerpt ooo-empty">No results.</p>
        )
      ) : null}
      <Pagination pagination={pagination} />
    </div>
  )
}
