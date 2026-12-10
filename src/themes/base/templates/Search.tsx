import React from 'react'

import { formatDate } from '@/utilities/formatDate'

import type { SearchTemplateProps } from '../../contract'
import { Pagination } from '../Pagination'
import { SearchForm } from '../SearchForm'

/** Search results (posts and pages). With an empty query it shows just the form. */
export function Search({ pagination, query, results, settings, totalResults }: SearchTemplateProps) {
  return (
    <div className="index archive archive-search">
      <div className="archive-header">
        <h1 className="archive-title">{query ? `Search results for “${query}”` : 'Search'}</h1>
        {query ? (
          <p className="dek archive-description">
            {totalResults === 1 ? '1 result' : `${totalResults} results`}
          </p>
        ) : null}
      </div>
      <SearchForm className="search-form search-form-page" id="search-page-input" query={query} />
      {query ? (
        <section className="index-list">
          {results.length ? (
            results.map((result) => {
              const date = formatDate(result.date, settings)
              return (
                <a className="index-item" data-card href={result.href} key={result.id}>
                  <h2>{result.protected ? `Protected: ${result.title}` : result.title}</h2>
                  <p className="index-byline">
                    {result.type === 'page' ? <span className="kicker">Page</span> : null}
                    {result.type === 'post' && date ? (
                      <time dateTime={result.date ?? undefined}>{date}</time>
                    ) : null}
                  </p>
                  {result.excerpt ? <p>{result.excerpt}</p> : null}
                </a>
              )
            })
          ) : (
            <p className="dek">Nothing matched your search. Try different words.</p>
          )}
        </section>
      ) : null}
      <Pagination pagination={pagination} />
    </div>
  )
}
