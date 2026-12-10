import React from 'react'

import { formatDate } from '@/utilities/formatDate'

import { Pagination } from '../../base/Pagination'
import { SearchForm } from '../../base/SearchForm'
import type { SearchTemplateProps } from '../../contract'
import { ArrowIcon } from '../icons'

/** Search: a large hairline search field, then results as ruled rows (posts and pages mixed). */
export function Search({ pagination, query, results, settings, totalResults }: SearchTemplateProps) {
  return (
    <div className="index ooo-archive ooo-search archive-search">
      <div className="ooo-page-head">
        <p className="ooo-eyebrow">Search</p>
        <h1 className="archive-title ooo-page-title">{query ? `Results for “${query}”` : 'Where should we take you?'}</h1>
        {query ? <p className="ooo-page-dek">{totalResults === 1 ? '1 result' : `${totalResults} results`}</p> : null}
      </div>
      <SearchForm className="search-form search-form-page" id="search-page-input" query={query} />
      {query ? (
        results.length ? (
          <ol className="ooo-results">
            {results.map((result) => {
              const date = result.type === 'post' ? formatDate(result.date, settings) : null
              return (
                <li key={`${result.type}-${result.id}`}>
                  <a className="ooo-result" data-card="" href={result.href}>
                    <span className="ooo-eyebrow">{result.type === 'page' ? 'Page' : 'Story'}</span>
                    <h2 className="ooo-result-title">{result.protected ? `Protected: ${result.title}` : result.title}</h2>
                    {result.excerpt ? <p className="ooo-result-excerpt">{result.excerpt}</p> : null}
                    {date ? (
                      <p className="ooo-result-date">
                        <time dateTime={result.date ?? undefined}>{date}</time>
                      </p>
                    ) : null}
                    <span aria-hidden="true" className="ooo-tile-arrow">
                      <ArrowIcon />
                    </span>
                  </a>
                </li>
              )
            })}
          </ol>
        ) : (
          <p className="ooo-empty">Nothing matches that yet. Try a place, a hotel or a feeling.</p>
        )
      ) : null}
      <Pagination pagination={pagination} />
    </div>
  )
}
