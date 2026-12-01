import React from 'react'

import { CommentForm } from '@/frontend/comments/CommentForm'
import { ReplyLink } from '@/frontend/comments/ReplyLink'
import type { CommentThread } from '@/frontend/data/comments'

import type { CommentsTemplateProps } from '../../contract'

function Thread({
  canReply,
  comments,
  formatDate,
  level,
  maxDepth,
  postPath,
}: {
  canReply: boolean
  comments: CommentThread[]
  formatDate: (iso: string) => string
  level: number
  maxDepth: number
  postPath: string
}) {
  return (
    <ol className={level === 1 ? 'comment-list' : 'comment-children'}>
      {comments.map((comment) => (
        <li className="comment" id={`comment-${comment.id}`} key={comment.id}>
          <article className="comment-body-wrap">
            <div className="comment-meta">
              <span className="comment-author">
                {comment.authorUrl ? (
                  <a href={comment.authorUrl} rel="nofollow ugc noopener" target="_blank">
                    {comment.authorName}
                  </a>
                ) : (
                  comment.authorName
                )}
              </span>{' '}
              <a className="comment-date" href={`#comment-${comment.id}`}>
                <time dateTime={comment.createdAt}>{formatDate(comment.createdAt)}</time>
              </a>
            </div>
            <div className="comment-text">
              {comment.body.split(/\n{2,}/).map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>
            {canReply && level < maxDepth ? (
              <p className="comment-reply">
                <ReplyLink
                  authorName={comment.authorName}
                  href={`${postPath}?replyTo=${comment.id}#respond`}
                  id={comment.id}
                />
              </p>
            ) : null}
          </article>
          {comment.children.length ? (
            <Thread
              canReply={canReply}
              comments={comment.children}
              formatDate={formatDate}
              level={level + 1}
              maxDepth={maxDepth}
              postPath={postPath}
            />
          ) : null}
        </li>
      ))}
    </ol>
  )
}

/** Comments under a post: threaded list of approved comments, then the form (or a closed notice). */
export function Comments(props: CommentsTemplateProps) {
  const { closedMessage, count, form, formatDate, open, postPath, settings, threads } = props

  return (
    <section aria-labelledby="comments-title" className="comments" id="comments">
      <h2 className="comments-title" id="comments-title">
        {count === 0 ? 'Comments' : `${count} ${count === 1 ? 'comment' : 'comments'}`}
      </h2>
      {threads.length ? (
        <Thread
          canReply={open}
          comments={threads}
          formatDate={formatDate}
          level={1}
          maxDepth={settings.threadDepth}
          postPath={postPath}
        />
      ) : (
        <p className="comments-empty">{open ? 'No comments yet. Be the first.' : 'No comments.'}</p>
      )}
      {open ? (
        <div className="comment-respond">
          <h3 className="comment-respond-title">Leave a comment</h3>
          <CommentForm {...form} />
        </div>
      ) : (
        <p className="comments-closed">{closedMessage ?? 'Comments are closed.'}</p>
      )}
    </section>
  )
}
