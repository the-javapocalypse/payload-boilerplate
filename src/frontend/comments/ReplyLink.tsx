'use client'

import React from 'react'

/**
 * "Reply" link. Without JavaScript it is a normal link to `?replyTo=<id>#respond`, which the
 * server uses to pre-set the parent. With JavaScript it sets the parent in place.
 */
export function ReplyLink({ authorName, href, id }: { authorName: string; href: string; id: number }) {
  return (
    <a
      aria-label={`Reply to ${authorName}`}
      className="comment-reply-link"
      href={href}
      onClick={(event) => {
        event.preventDefault()
        window.dispatchEvent(new CustomEvent('comment-reply', { detail: { id, name: authorName } }))
        document.getElementById('respond')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }}
    >
      Reply
    </a>
  )
}
