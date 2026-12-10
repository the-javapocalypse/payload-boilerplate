import nodemailer from 'nodemailer'
import { getPayload, Payload } from 'payload'
import config from '@/payload.config'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { signFormToken } from '@/frontend/antispam'
import { buildEmailAdapter, parseEmailEnv } from '@/email/adapter'
import { FORM_TOKEN_SCOPE, submitForm } from '@/frontend/forms/submit'

let payload: Payload
let originalEmail: Payload['email']
let originalSendEmail: Payload['sendEmail']
const sent: Record<string, unknown>[] = []
const lexical = (text: string) => ({
  root: {
    children: [{ children: [{ text, type: 'text', version: 1 }], type: 'paragraph', version: 1 }],
    direction: 'ltr',
    format: '',
    indent: 0,
    type: 'root',
    version: 1,
  },
})
const created = { forms: [] as number[], users: [] as number[] }

type JsonMail = { message: string }

type Parsed = { from: { address: string }; html: string; subject: string; text: string; to: { address: string }[] }

describe('email delivery', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    originalEmail = payload.email
    originalSendEmail = payload.sendEmail
    // jsonTransport builds the message and returns it instead of sending it.
    const transport = nodemailer.createTransport({ jsonTransport: true })
    const realSend = transport.sendMail.bind(transport)
    transport.sendMail = (async (message: never) => {
      const info = (await realSend(message)) as JsonMail
      sent.push(JSON.parse(info.message))
      return info
    }) as never
    const settings = parseEmailEnv({ EMAIL_FROM_ADDRESS: 'noreply@mail.example.test', EMAIL_FROM_NAME: 'Test Site', NEXT_PUBLIC_SERVER_URL: 'https://site.example.test', SMTP_HOST: 'unused' })
    const adapter = await buildEmailAdapter(settings, { transport })!
    // payload.sendEmail is bound to the adapter at init, so swap both.
    payload.email = adapter({ payload })
    payload.sendEmail = ((message: never) => payload.email.sendEmail(message)) as Payload['sendEmail']
  })

  afterAll(async () => {
    payload.email = originalEmail
    payload.sendEmail = originalSendEmail
    for (const id of created.forms) {
      await payload.delete({ collection: 'form-submissions', overrideAccess: true, where: { form: { equals: id } } })
      await payload.delete({ collection: 'forms', id, overrideAccess: true })
    }
    for (const id of created.users) await payload.delete({ collection: 'users', id })
  })

  it('sends a branded password reset email with a link to the admin reset route', async () => {
    const user = await payload.create({ collection: 'users', data: { email: 'reset-mail@example.test', password: 'pw-reset-mail-1', role: 'contributor' } })
    created.users.push(user.id)
    sent.length = 0
    const prev = process.env.NEXT_PUBLIC_SERVER_URL
    process.env.NEXT_PUBLIC_SERVER_URL = 'https://site.example.test'
    try {
      await payload.forgotPassword({ collection: 'users', data: { email: 'reset-mail@example.test' } })
    } finally {
      if (prev === undefined) delete process.env.NEXT_PUBLIC_SERVER_URL
      else process.env.NEXT_PUBLIC_SERVER_URL = prev
    }
    expect(sent).toHaveLength(1)
    const mail = sent[0] as unknown as Parsed
    expect(mail.to[0].address).toBe('reset-mail@example.test')
    expect(mail.subject).toMatch(/^Reset your password for .+/)
    expect(mail.html).toMatch(/https:\/\/site\.example\.test\/admin\/reset\/[0-9a-f]{20,}/)
    expect(mail.text).toMatch(/https:\/\/site\.example\.test\/admin\/reset\//)
  })

  it('dispatches a form notification through sendEmail from the configured sender', async () => {
    const form = await payload.create({
      collection: 'forms',
      data: {
        confirmationMessage: lexical('Thanks'),
        confirmationType: 'message',
        emails: [{ message: lexical('{{name}} wrote'), emailFrom: '"Old" <old@example.test>', emailTo: 'owner@example.test', replyTo: '{{email}}', subject: 'New message from {{name}}' }],
        fields: [
          { blockType: 'text', label: 'Name', name: 'name', required: true },
          { blockType: 'email', label: 'Email', name: 'email', required: true },
        ],
        title: 'int-email-form',
      } as never,
      overrideAccess: true,
    })
    created.forms.push(form.id)
    sent.length = 0
    const now = Date.now()
    const result = await submitForm(
      payload,
      { formId: form.id, token: signFormToken(FORM_TOKEN_SCOPE, form.id, now - 10_000), values: { email: 'visitor@example.test', name: 'Visitor' } },
      { ip: '203.0.113.200', now },
    )
    expect(result.ok).toBe(true)
    expect(sent).toHaveLength(1)
    const mail = sent[0] as unknown as Parsed
    expect(mail.to[0].address).toBe('owner@example.test')
    expect(mail.subject).toBe('New message from Visitor')
    // The plugin hook is wired at config time from process env; the form's own "Old" sender is replaced.
    expect(mail.from.address).toBe(parseEmailEnv(process.env).fromAddress)
    expect(mail.from.address).not.toBe('old@example.test')
  })
})
