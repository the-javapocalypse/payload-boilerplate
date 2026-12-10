import { describe, expect, it } from 'vitest'

import { buildEmailAdapter, describeEmailMode, parseEmailEnv } from '@/email/adapter'
import { withConfiguredSender } from '@/email/forms'
import { resetPasswordEmail } from '@/email/templates'
import { htmlToText } from '@/email/text'

describe('parseEmailEnv', () => {
  it('is log-only without SMTP_HOST and never throws', () => {
    const s = parseEmailEnv({})
    expect(s.mode).toBe('log')
    expect(buildEmailAdapter(s)).toBeUndefined()
    expect(describeEmailMode(s)).toMatch(/log-only/)
  })

  it('parses SMTP settings with defaults', () => {
    const s = parseEmailEnv({ SMTP_HOST: 'smtp.example.test', SMTP_PASS: 'p', SMTP_USER: 'u' })
    expect(s).toMatchObject({ auth: { pass: 'p', user: 'u' }, host: 'smtp.example.test', mode: 'smtp', port: 587, secure: false })
  })

  it('uses implicit TLS on 465 unless SMTP_SECURE says otherwise', () => {
    expect(parseEmailEnv({ SMTP_HOST: 'h', SMTP_PORT: '465' })).toMatchObject({ port: 465, secure: true })
    expect(parseEmailEnv({ SMTP_HOST: 'h', SMTP_PORT: '465', SMTP_SECURE: 'false' })).toMatchObject({ secure: false })
    expect(parseEmailEnv({ SMTP_HOST: 'h', SMTP_SECURE: 'TRUE' })).toMatchObject({ secure: true })
  })

  it('falls back on an invalid port and omits auth without a user', () => {
    const s = parseEmailEnv({ SMTP_HOST: 'h', SMTP_PORT: 'abc' })
    expect(s).toMatchObject({ auth: undefined, port: 587 })
  })

  it('derives the sender from env, the site url and the site name', () => {
    expect(parseEmailEnv({ EMAIL_FROM_ADDRESS: 'a@b.test', EMAIL_FROM_NAME: 'Me' })).toMatchObject({ fromAddress: 'a@b.test', fromName: 'Me' })
    expect(parseEmailEnv({ NEXT_PUBLIC_SERVER_URL: 'https://blog.example.org' }).fromAddress).toBe('noreply@blog.example.org')
    expect(parseEmailEnv({ NEXT_PUBLIC_SERVER_URL: 'http://localhost:3000' }).fromAddress).toBe('noreply@example.com')
    expect(parseEmailEnv({}).fromName).toBeTruthy()
  })

  it('never puts credentials in the startup line', () => {
    const line = describeEmailMode(parseEmailEnv({ SMTP_HOST: 'h', SMTP_PASS: 'secret-pw', SMTP_USER: 'secret-user' }))
    expect(line).not.toMatch(/secret/)
  })
})

describe('email helpers', () => {
  it('builds an escaped reset email', () => {
    const { html, subject } = resetPasswordEmail({ expiresInMinutes: 60, resetUrl: 'https://x.test/admin/reset/t?a=1&b=2', siteTitle: 'A <b> Site' })
    expect(subject).toBe('Reset your password for A <b> Site')
    expect(html).toContain('A &lt;b&gt; Site')
    expect(html).toContain('a=1&amp;b=2')
  })

  it('converts html to text keeping link targets', () => {
    const text = htmlToText('<p>Hi &amp; bye</p><p><a href="https://x.test/r">Reset</a></p><style>p{}</style>')
    expect(text).toBe('Hi & bye\n\nReset (https://x.test/r)')
  })

  it('forces the configured sender on form emails', () => {
    const [out] = withConfiguredSender({ fromAddress: 'n@x.test', fromName: 'My "Site"' })([{ from: 'old@x.test', to: 't@x.test' }])
    expect(out).toMatchObject({ from: '"My Site" <n@x.test>', to: 't@x.test' })
  })
})
