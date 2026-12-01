import React from 'react'

import { Pagination } from '../../base/Pagination'
import { SearchForm } from '../../base/SearchForm'
import type { SearchTemplateProps } from '../../contract'
import { formatDate } from '@/utilities/formatDate'

/** Search results as a card grid (no images: results mix posts and pages). */
export function Search({ pagination, query, results, settings, totalResults }: SearchTemplateProps) {
  return (
    <div className="index mag-archive archive-search">
      <div className="mag-archive-header">
        <p className="mag-kicker">Search</p>
        <h1 className="archive-title">{query ? `Results for “${query}”` : 'Search'}</h1>
        {query ? (
          <p className="mag-excerpt">{totalResults === 1 ? '1 result' : `${totalResults} results`}</p>
        ) : null}
      </div>
      <SearchForm className="search-form search-form-page" id="search-page-input" query={query} />
      {query ? (
        results.length ? (
          <section aria-label="Results" className="mag-grid">
            {results.map((result) => {
              const date = result.type === 'post' ? formatDate(result.date, settings) : null
              return (
                <a className="mag-card" href={result.href} key={result.id}>
                  <div className="mag-card-body">
                    <p className="mag-kicker">{result.type === 'page' ? 'Page' : 'Post'}</p>
                    <h2>{result.protected ? `Protected: ${result.title}` : result.title}</h2>
                    {result.excerpt ? <p className="mag-excerpt">{result.excerpt}</p> : null}
                    {date ? (
                      <p className="mag-byline">
                        <time dateTime={result.date ?? undefined}>{date}</time>
                      </p>
                    ) : null}
                  </div>
                </a>
              )
            })}
          </section>
        ) : (
          <p className="mag-excerpt">Nothing matched your search. Try different words.</p>
        )
      ) : null}
      <Pagination pagination={pagination} />
    </div>
  )
}
