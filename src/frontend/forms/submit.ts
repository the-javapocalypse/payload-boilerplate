import type { Payload } from 'payload'

import {
  hashIpFor,
  rateLimitFor,
  RATE_LIMIT_WINDOW_MS,
  verifyFormToken,
} from '@/frontend/antispam'

import { validateSubmission, type FormFieldDef } from './validate'

/** Scope shared by `signFormToken` (page render) and `verifyFormToken` (submit). */
export const FORM_TOKEN_SCOPE = 'form-builder'
const IP_SCOPE = 'form-ip'

export type FormSubmitInput = {
  formId: number | string
  /** Honeypot: real visitors never see or fill this. */
  honeypot?: string
  token?: string
  /** Raw field values keyed by field name. */
  values: Record<string, unknown>
}

export type FormSubmitContext = {
  ip?: string | null
  now?: number
}

export type FormSubmitResult = {
  /** Field errors keyed by field name. */
  errors?: Record<string, string>
  message?: string
  ok: boolean
  /** Where to send the visitor after success, when the form is set to redirect. */
  redirect?: string
  /** `dropped` = honeypot hit, nothing stored (the visitor still sees success). */
  outcome?: 'dropped' | 'stored'
}

/** Only same-site paths and http(s) URLs are followed. */
export function safeRedirect(url: unknown): string | undefined {
  if (typeof url !== 'string') return undefined
  const value = url.trim()
  if (value.startsWith('/') && !value.startsWith('//')) return value
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : undefined
  } catch {
    return undefined
  }
}

const fail = (message: string, errors?: Record<string, string>): FormSubmitResult => ({ errors, message, ok: false })

/**
 * Validates a public form submission against the form's field definitions and stores it. Pure of
 * Next.js: the server action gathers the request context and calls this. Uses overrideAccess
 * because the submissions collection refuses direct creates.
 */
export async function submitForm(
  payload: Payload,
  input: FormSubmitInput,
  ctx: FormSubmitContext = {},
): Promise<FormSubmitResult> {
  const now = ctx.now ?? Date.now()
  const form = await payload
    .findByID({ collection: 'forms', depth: 0, id: input.formId, overrideAccess: true })
    .catch(() => null)
  if (!form) return fail('This form is no longer available.')

  // Bots fill every field. Pretend it worked and store nothing.
  const redirect = form.confirmationType === 'redirect' ? safeRedirect(form.redirect?.url) : undefined
  if (input.honeypot && input.honeypot.trim()) return { ok: true, outcome: 'dropped', redirect }

  const tokenCheck = verifyFormToken(FORM_TOKEN_SCOPE, form.id, input.token, { now })
  if (!tokenCheck.ok) {
    return fail(
      tokenCheck.reason === 'tooFast'
        ? 'That was quick. Please wait a few seconds and send it again.'
        : 'This form has expired. Reload the page and try again.',
    )
  }

  const { data, errors } = validateSubmission((form.fields ?? []) as FormFieldDef[], input.values)
  if (Object.keys(errors).length) return fail('Please fix the highlighted fields.', errors)

  // Rate limit by salted IP hash, counted in the database so it works across processes.
  const ipHash = hashIpFor(IP_SCOPE, ctx.ip || 'unknown')
  const recent = await payload.count({
    collection: 'form-submissions',
    overrideAccess: true,
    where: {
      and: [
        { ipHash: { equals: ipHash } },
        { createdAt: { greater_than: new Date(now - RATE_LIMIT_WINDOW_MS).toISOString() } },
      ],
    },
  })
  if (recent.totalDocs >= rateLimitFor(ctx.ip)) return fail('You are sending too fast. Please try again in a few minutes.')

  await payload.create({
    collection: 'form-submissions',
    data: { form: form.id, ipHash, submissionData: data },
    overrideAccess: true,
  })

  return { ok: true, outcome: 'stored', redirect }
}
