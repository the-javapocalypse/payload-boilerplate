import { describe, expect, it, vi } from 'vitest'

import { generateResetEmailHTML, generateResetEmailSubject, resetUrlFor } from '@/email/resetPassword'
import { sendEmailSafely } from '@/email/send'
import { siteConfig } from '@/site.config'

const message = { html: '<p>hi</p>', subject: 'Hello', text: 'hi', to: 'a@example.test' }

function fakePayload(sendEmail: () => Promise<unknown>) {
  return { logger: { error: vi.fn() }, sendEmail: vi.fn(sendEmail) } as never as { logger: { error: ReturnType<typeof vi.fn> }; sendEmail: ReturnType<typeof vi.fn> } & import('payload').Payload
}

describe('sendEmailSafely', () => {
  it('returns true and passes the message through on success', async () => {
    const payload = fakePayload(async () => undefined)
    expect(await sendEmailSafely(payload, message)).toBe(true)
    expect(payload.sendEmail).toHaveBeenCalledWith(message)
    expect(payload.logger.error).not.toHaveBeenCalled()
  })

  it('swallows errors, logs only the subject and message, never the body', async () => {
    const payload = fakePayload(async () => {
      throw new Error('connect ECONNREFUSED')
    })
    expect(await sendEmailSafely(payload, message)).toBe(false)
    const logged = payload.logger.error.mock.calls[0][0] as string
    expect(logged).toBe('Email "Hello" could not be sent: connect ECONNREFUSED')
    expect(logged).not.toContain('<p>hi</p>')
  })

  it('logs a generic reason for non-Error throws', async () => {
    const payload = fakePayload(() => Promise.reject('nope'))
    expect(await sendEmailSafely(payload, message)).toBe(false)
    expect(payload.logger.error.mock.calls[0][0]).toContain('unknown error')
  })
})

type Req = Parameters<typeof resetUrlFor>[0]
function fakeReq(opts: { findGlobal?: () => Promise<unknown>; serverURL?: string } = {}): Req {
  return {
    payload: {
      config: { admin: { routes: { reset: '/reset' } }, routes: { admin: '/admin' }, serverURL: opts.serverURL },
      findGlobal: opts.findGlobal ?? (async () => ({ siteTitle: '  My Blog  ' })),
    },
  } as never
}

describe('reset password email', () => {
  it('builds the reset URL from the public server URL, trimming trailing slashes', () => {
    const prev = process.env.NEXT_PUBLIC_SERVER_URL
    try {
      process.env.NEXT_PUBLIC_SERVER_URL = 'https://blog.example.org//'
      expect(resetUrlFor(fakeReq(), 'tok')).toBe('https://blog.example.org/admin/reset/tok')
      delete process.env.NEXT_PUBLIC_SERVER_URL
      expect(resetUrlFor(fakeReq({ serverURL: 'https://cfg.example.org/' }), 'tok')).toBe('https://cfg.example.org/admin/reset/tok')
      expect(resetUrlFor(fakeReq(), 'tok')).toBe('http://localhost:3000/admin/reset/tok')
    } finally {
      if (prev === undefined) delete process.env.NEXT_PUBLIC_SERVER_URL
      else process.env.NEXT_PUBLIC_SERVER_URL = prev
    }
  })

  it('returns an empty body without a request or token', async () => {
    expect(await generateResetEmailHTML()).toBe('')
    expect(await generateResetEmailHTML({ req: fakeReq() })).toBe('')
    expect(await generateResetEmailHTML({ token: 'x' })).toBe('')
  })

  it('renders the link, expiry and the trimmed site title', async () => {
    const html = await generateResetEmailHTML({ req: fakeReq(), token: 'abc123' })
    expect(html).toContain('/admin/reset/abc123')
    expect(html).toContain('My Blog')
    expect(html).toContain('60 minutes')
  })

  it('falls back to the configured site name when settings are blank or unreadable', async () => {
    expect(await generateResetEmailSubject({ req: fakeReq() })).toBe('Reset your password for My Blog')
    expect(await generateResetEmailSubject({ req: fakeReq({ findGlobal: async () => ({ siteTitle: '   ' }) }) })).toBe(
      `Reset your password for ${siteConfig.name}`,
    )
    expect(await generateResetEmailSubject({ req: fakeReq({ findGlobal: async () => Promise.reject(new Error('db down')) }) })).toBe(
      `Reset your password for ${siteConfig.name}`,
    )
    expect(await generateResetEmailSubject()).toBe(`Reset your password for ${siteConfig.name}`)
  })
})
