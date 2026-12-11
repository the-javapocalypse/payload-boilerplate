import { payloadEditable } from '@payload-inline-visual-editor/react'
import { RichText } from '@payloadcms/richtext-lexical/react'
import React from 'react'
import { getPayload } from 'payload'

import { signFormToken } from '@/frontend/antispam'
import config from '@/payload.config'
import type { Form } from '@/payload-types'

import { submitFormAction } from './actions'
import { FormClient, type ClientField } from './FormClient'
import { FORM_TOKEN_SCOPE } from './submit'

type Props = {
  /** The block's `form` value: an id or an already populated document. */
  form: Form | string | null | undefined
  intro?: string | null
  /** Inline-editor path of the block, e.g. `layout.2`. */
  path: string
}

/**
 * Loads the chosen form (with overrideAccess: the Forms collection is admin/editor only, the public
 * form only ever gets the public subset of fields) and renders it. Themes call this from their
 * `formBlock` renderer and style it through the `.form-block*` classes.
 */
function defaultOf(field: object): boolean | string | null | undefined {
  const value = (field as { defaultValue?: unknown }).defaultValue
  if (typeof value === 'number') return String(value)
  return typeof value === 'string' || typeof value === 'boolean' ? value : undefined
}

export async function FormBlockServer({ form, intro, path }: Props) {
  const id = typeof form === 'object' && form ? form.id : form
  let doc: Form | null = null
  if (id != null) {
    const payload = await getPayload({ config: await config })
    doc = await payload.findByID({ collection: 'forms', depth: 0, id, overrideAccess: true }).catch(() => null)
  }

  if (!doc) {
    return (
      <div className="form-block form-block--empty" {...payloadEditable(`${path}.form`)}>
        Choose a form for this block.
      </div>
    )
  }

  const fields: ClientField[] = (doc.fields ?? []).map((field) => {
    if (field.blockType === 'message') {
      return { blockType: 'message', node: field.message ? <RichText data={field.message as never} /> : null }
    }
    return {
      blockType: field.blockType,
      defaultValue: defaultOf(field),
      label: 'label' in field ? field.label : undefined,
      name: 'name' in field ? field.name : undefined,
      options: 'options' in field ? field.options : undefined,
      placeholder: 'placeholder' in field ? (field.placeholder as string | null | undefined) : undefined,
      required: 'required' in field ? field.required : undefined,
    }
  })

  const success =
    doc.confirmationType === 'redirect' ? (
      <p>Redirecting...</p>
    ) : doc.confirmationMessage ? (
      <RichText data={doc.confirmationMessage as never} />
    ) : (
      <p>Thanks. Your message has been sent.</p>
    )

  return (
    <div className="form-block">
      {intro ? <p className="form-block-intro" {...payloadEditable(`${path}.intro`)}>{intro}</p> : null}
      <FormClient
        action={submitFormAction}
        fields={fields}
        formId={doc.id}
        submitLabel={doc.submitButtonLabel || 'Send'}
        success={success}
        token={signFormToken(FORM_TOKEN_SCOPE, doc.id)}
      />
    </div>
  )
}
