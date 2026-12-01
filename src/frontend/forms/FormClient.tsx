'use client'

import React, { useActionState } from 'react'

import type { FormState } from './actions'

export type ClientField = {
  blockType: string
  defaultValue?: boolean | string | null
  label?: string | null
  name?: string | null
  /** Pre-rendered rich text for `message` fields. */
  node?: React.ReactNode
  options?: { label?: string | null; value?: string | null }[] | null
  placeholder?: string | null
  required?: boolean | null
  width?: number | null
}

type Props = {
  action: (state: FormState, formData: FormData) => Promise<NonNullable<FormState>>
  fields: ClientField[]
  formId: number | string
  /** Pre-rendered confirmation message (shown in place of the form after success). */
  success: React.ReactNode
  submitLabel: string
  token: string
}

/**
 * The public form. Works without JavaScript (a plain POST to the server action); with JS the
 * result shows in place and a redirect form navigates after success.
 */
export function FormClient({ action, fields, formId, submitLabel, success, token }: Props) {
  const [state, formAction, pending] = useActionState(action, null)
  const errors = (state && !state.ok && state.errors) || {}
  const redirect = state?.ok ? state.redirect : undefined

  React.useEffect(() => {
    if (redirect) window.location.assign(redirect)
  }, [redirect])

  if (state?.ok) {
    return (
      <div className="form-block-success" role="status">
        {success}
      </div>
    )
  }

  const ids = (name: string) => ({ error: `form-${formId}-${name}-error`, input: `form-${formId}-${name}` })

  return (
    <form action={formAction} className="form-block-form" noValidate={false}>
      {state && !state.ok ? (
        <p className="form-block-error" role="alert">
          {state.message}
        </p>
      ) : null}
      <input name="__formId" type="hidden" value={formId} />
      <input name="__token" type="hidden" value={token} />
      {fields.map((field, index) => {
        if (field.blockType === 'message') {
          return (
            <div className="form-block-message" key={index}>
              {field.node}
            </div>
          )
        }
        const name = field.name
        if (!name) return null
        const { error, input } = ids(name)
        const message = errors[name]
        const label = field.label || name
        const common = {
          'aria-describedby': message ? error : undefined,
          'aria-invalid': message ? true : undefined,
          id: input,
          name,
          required: Boolean(field.required),
        } as const
        const defaultText = typeof field.defaultValue === 'string' ? field.defaultValue : undefined

        if (field.blockType === 'checkbox') {
          return (
            <div className="form-block-field form-block-field--checkbox" key={name}>
              <label htmlFor={input}>
                <input defaultChecked={field.defaultValue === true} type="checkbox" value="true" {...common} />{' '}
                {label}
                {field.required ? <span className="form-block-required"> (required)</span> : null}
              </label>
              {message ? (
                <p className="form-block-field-error" id={error}>
                  {message}
                </p>
              ) : null}
            </div>
          )
        }

        let control: React.ReactNode
        if (field.blockType === 'textarea') {
          control = <textarea defaultValue={defaultText} maxLength={5000} placeholder={field.placeholder ?? undefined} rows={6} {...common} />
        } else if (field.blockType === 'select') {
          control = (
            <select defaultValue={defaultText ?? ''} {...common}>
              <option value="">{field.placeholder || 'Select...'}</option>
              {(field.options ?? []).map((option) => (
                <option key={option.value} value={option.value ?? ''}>
                  {option.label || option.value}
                </option>
              ))}
            </select>
          )
        } else {
          const type = field.blockType === 'email' ? 'email' : field.blockType === 'number' ? 'number' : 'text'
          control = (
            <input
              autoComplete={field.blockType === 'email' ? 'email' : undefined}
              defaultValue={defaultText}
              maxLength={500}
              placeholder={field.placeholder ?? undefined}
              step={field.blockType === 'number' ? 'any' : undefined}
              type={type}
              {...common}
            />
          )
        }

        return (
          <div className="form-block-field" key={name}>
            <label htmlFor={input}>
              {label}
              {field.required ? <span className="form-block-required"> (required)</span> : null}
            </label>
            {control}
            {message ? (
              <p className="form-block-field-error" id={error}>
                {message}
              </p>
            ) : null}
          </div>
        )
      })}
      {/* Honeypot: hidden from people and assistive tech, tempting to bots. */}
      <div aria-hidden="true" className="form-block-hp" style={{ left: '-10000px', position: 'absolute' }}>
        <label htmlFor={`form-${formId}-hp`}>Leave this empty</label>
        <input autoComplete="off" id={`form-${formId}-hp`} name="website_url_confirm" tabIndex={-1} type="text" />
      </div>
      <button className="form-block-submit" disabled={pending} type="submit">
        {pending ? 'Sending...' : submitLabel}
      </button>
    </form>
  )
}
