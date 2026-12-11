'use client'

import React, { useActionState } from 'react'

import type { CommentFormState } from './actions'

type Props = {
  action: (state: CommentFormState, formData: FormData) => Promise<NonNullable<CommentFormState>>
  /** Pre-filled name for a logged-in user (name and email fields are then hidden). */
  loggedInAs: string | null
  /** Initial parent from `?replyTo=` (the no-JS reply path). */
  parentId: string | null
  parentName: string | null
  postId: string
  requireNameEmail: boolean
  token: string
}

/**
 * The comment form. Works without JavaScript (a plain POST to the server action); with JS the
 * result shows in place. Reply links call `window.dispatchEvent(new CustomEvent('comment-reply'))`.
 */
export function CommentForm({ action, loggedInAs, parentId, parentName, postId, requireNameEmail, token }: Props) {
  const [state, formAction, pending] = useActionState(action, null)
  const [reply, setReply] = React.useState<{ id: string | null; name: string | null }>({
    id: parentId,
    name: parentName,
  })

  React.useEffect(() => {
    const onReply = (event: Event) => {
      const detail = (event as CustomEvent<{ id: string; name: string }>).detail
      setReply({ id: detail.id, name: detail.name })
      document.getElementById('comment-body')?.focus()
    }
    window.addEventListener('comment-reply', onReply)
    return () => window.removeEventListener('comment-reply', onReply)
  }, [])

  const errors = (state && !state.ok && state.errors) || {}
  const done = state?.ok ? state : null

  if (done) {
    return (
      <p className="comment-notice" id="respond" role="status">
        {done.message}
      </p>
    )
  }

  return (
    <form action={formAction} className="comment-form" id="respond">
      {state && !state.ok ? (
        <p className="comment-error" role="alert">
          {state.message}
        </p>
      ) : null}
      {reply.id ? (
        <p className="comment-replying">
          Replying to {reply.name ?? 'a comment'}.{' '}
          <button className="comment-cancel-reply" onClick={() => setReply({ id: null, name: null })} type="button">
            Cancel reply
          </button>
        </p>
      ) : null}
      <input name="postId" type="hidden" value={postId} />
      <input name="token" type="hidden" value={token} />
      <input name="parent" type="hidden" value={reply.id ?? ''} />
      <div className="comment-field">
        <label htmlFor="comment-body">Comment</label>
        <textarea
          aria-describedby={errors.body ? 'comment-body-error' : undefined}
          aria-invalid={errors.body ? true : undefined}
          id="comment-body"
          maxLength={5000}
          name="body"
          required
          rows={6}
        />
        {errors.body ? (
          <p className="comment-field-error" id="comment-body-error">
            {errors.body}
          </p>
        ) : null}
      </div>
      {loggedInAs ? (
        <p className="comment-as">Commenting as {loggedInAs}.</p>
      ) : (
        <>
          <div className="comment-field">
            <label htmlFor="comment-name">Name{requireNameEmail ? ' (required)' : ''}</label>
            <input
              aria-describedby={errors.name ? 'comment-name-error' : undefined}
              autoComplete="name"
              id="comment-name"
              name="name"
              required={requireNameEmail}
              type="text"
            />
            {errors.name ? (
              <p className="comment-field-error" id="comment-name-error">
                {errors.name}
              </p>
            ) : null}
          </div>
          <div className="comment-field">
            <label htmlFor="comment-email">Email{requireNameEmail ? ' (required, never shown)' : ' (never shown)'}</label>
            <input
              aria-describedby={errors.email ? 'comment-email-error' : undefined}
              autoComplete="email"
              id="comment-email"
              name="email"
              required={requireNameEmail}
              type="email"
            />
            {errors.email ? (
              <p className="comment-field-error" id="comment-email-error">
                {errors.email}
              </p>
            ) : null}
          </div>
          <div className="comment-field">
            <label htmlFor="comment-url">Website (optional)</label>
            <input
              aria-describedby={errors.url ? 'comment-url-error' : undefined}
              autoComplete="url"
              id="comment-url"
              inputMode="url"
              name="url"
              type="text"
            />
            {errors.url ? (
              <p className="comment-field-error" id="comment-url-error">
                {errors.url}
              </p>
            ) : null}
          </div>
        </>
      )}
      {/* Honeypot: hidden from people and assistive tech, tempting to bots. */}
      <div aria-hidden="true" className="comment-hp" style={{ left: '-10000px', position: 'absolute' }}>
        <label htmlFor="comment-hp">Leave this empty</label>
        <input autoComplete="off" id="comment-hp" name="website_url_confirm" tabIndex={-1} type="text" />
      </div>
      <button className="comment-submit" disabled={pending} type="submit">
        {pending ? 'Posting...' : 'Post comment'}
      </button>
    </form>
  )
}
