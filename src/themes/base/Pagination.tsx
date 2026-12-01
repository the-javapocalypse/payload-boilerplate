import Link from 'next/link'
import React from 'react'

import type { Pagination as PaginationData } from '../contract'

/** Accessible previous / numbered / next links. Renders nothing for a single page. */
export function Pagination({ pagination }: { pagination: PaginationData | null }) {
  if (!pagination || pagination.totalPages <= 1) return null

  return (
    <nav aria-label="Pagination" className="pagination">
      {pagination.prev ? (
        <Link className="pagination-prev" href={pagination.prev} rel="prev">
          <span aria-hidden="true">←</span> Newer
        </Link>
      ) : (
        <span />
      )}
      <ul className="pagination-pages">
        {pagination.pages.map((item, index) =>
          item.kind === 'gap' ? (
            <li aria-hidden="true" className="pagination-gap" key={`gap-${index}`}>
              …
            </li>
          ) : (
            <li key={item.n}>
              {item.current ? (
                <span aria-current="page" className="pagination-current">
                  <span className="screen-reader-text">Page </span>
                  {item.n}
                </span>
              ) : (
                <Link href={item.href}>
                  <span className="screen-reader-text">Page </span>
                  {item.n}
                </Link>
              )}
            </li>
          ),
        )}
      </ul>
      {pagination.next ? (
        <Link className="pagination-next" href={pagination.next} rel="next">
          Older <span aria-hidden="true">→</span>
        </Link>
      ) : (
        <span />
      )}
    </nav>
  )
}
