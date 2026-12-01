'use server'

import { headers } from 'next/headers'
import { getPayload } from 'payload'

import { clientIp } from '@/frontend/antispam'
import config from '@/payload.config'

import { submitForm, type FormSubmitResult } from './submit'

export type FormState = FormSubmitResult | null

const HONEYPOT = 'website_url_confirm'
/** Hidden inputs that are not form fields. */
const RESERVED = new Set([HONEYPOT, '__formId', '__token'])

/** Server action behind the public form block (works without JavaScript through `useActionState`). */
export async function submitFormAction(_prev: FormState, formData: FormData): Promise<FormSubmitResult> {
  const payload = await getPayload({ config: await config })
  const h = await headers()

  const rawId = formData.get('__formId')
  const formId = typeof rawId === 'string' ? Number(rawId) : NaN
  if (!Number.isInteger(formId)) return { message: 'This form is no longer available.', ok: false }

  const values: Record<string, unknown> = {}
  for (const [key, value] of formData.entries()) {
    if (RESERVED.has(key) || typeof value !== 'string') continue
    values[key] = value
  }
  const token = formData.get('__token')
  const honeypot = formData.get(HONEYPOT)

  return submitForm(
    payload,
    {
      formId,
      honeypot: typeof honeypot === 'string' ? honeypot : '',
      token: typeof token === 'string' ? token : '',
      values,
    },
    { ip: clientIp(h) },
  )
}
