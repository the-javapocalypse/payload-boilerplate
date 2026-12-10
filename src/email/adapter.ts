import { nodemailerAdapter } from '@payloadcms/email-nodemailer'
import type { EmailAdapter } from 'payload'
import type { Transporter } from 'nodemailer'

import { siteConfig } from '@/site.config'

import { htmlToText } from './text'

type Env = Record<string, string | undefined>

export type EmailSettings =
  | { fromAddress: string; fromName: string; mode: 'log' }
  | {
      auth?: { pass: string; user: string }
      fromAddress: string
      fromName: string
      host: string
      mode: 'smtp'
      port: number
      secure: boolean
    }

const clean = (value: string | undefined): string => (value ?? '').trim()

/** Default sender: noreply@<site host>, or a placeholder while the site URL is still localhost. */
function defaultFromAddress(env: Env): string {
  try {
    const host = new URL(clean(env.NEXT_PUBLIC_SERVER_URL)).hostname
    if (host && host !== 'localhost' && host !== '127.0.0.1' && host !== '[::1]') return `noreply@${host}`
  } catch {
    // no usable site URL
  }
  return 'noreply@example.com'
}

function parseBool(value: string | undefined): boolean | undefined {
  const v = clean(value).toLowerCase()
  if (['1', 'true', 'yes', 'on'].includes(v)) return true
  if (['0', 'false', 'no', 'off'].includes(v)) return false
  return undefined
}

function parsePort(value: string | undefined, fallback: number): number {
  const n = Number(clean(value))
  return Number.isInteger(n) && n > 0 && n < 65536 ? n : fallback
}

/** Pure env parsing. Never throws: missing SMTP_HOST means log-only mode. */
export function parseEmailEnv(env: Env): EmailSettings {
  const fromAddress = clean(env.EMAIL_FROM_ADDRESS) || defaultFromAddress(env)
  const fromName = clean(env.EMAIL_FROM_NAME) || siteConfig.name
  const host = clean(env.SMTP_HOST)
  if (!host) return { fromAddress, fromName, mode: 'log' }

  const port = parsePort(env.SMTP_PORT, 587)
  // Implicit TLS is the norm on 465; everything else starts plain and upgrades with STARTTLS.
  const secure = parseBool(env.SMTP_SECURE) ?? port === 465
  const user = clean(env.SMTP_USER)
  const pass = env.SMTP_PASS ?? ''
  return { auth: user ? { pass, user } : undefined, fromAddress, fromName, host, mode: 'smtp', port, secure }
}

/** One line for the startup log. Never includes the user or password. */
export function describeEmailMode(settings: EmailSettings): string {
  if (settings.mode === 'log') {
    return 'Email: log-only mode (SMTP_HOST is not set); outgoing mail is printed to the log, nothing is delivered.'
  }
  return `Email: sending through SMTP ${settings.host}:${settings.port} (${settings.secure ? 'TLS' : 'STARTTLS if offered'}) from ${settings.fromName} <${settings.fromAddress}>.`
}

/**
 * Builds the Payload email adapter, or `undefined` for log-only mode (Payload then falls back to
 * printing mail to the console). Adds a plain-text part to every message that only has HTML.
 * `transport` is for tests.
 */
export function buildEmailAdapter(
  settings: EmailSettings,
  options: { transport?: Transporter } = {},
): Promise<EmailAdapter> | undefined {
  if (settings.mode === 'log' && !options.transport) return undefined

  const base = nodemailerAdapter({
    defaultFromAddress: settings.fromAddress,
    defaultFromName: settings.fromName,
    // Do not block startup or builds on a slow or wrong SMTP server; failures surface per message.
    skipVerify: true,
    ...(options.transport
      ? { transport: options.transport }
      : settings.mode === 'smtp'
        ? {
            transportOptions: {
              auth: settings.auth,
              connectionTimeout: 10_000,
              greetingTimeout: 10_000,
              host: settings.host,
              port: settings.port,
              secure: settings.secure,
              socketTimeout: 20_000,
            },
          }
        : {}),
  })

  return base.then((create) => (args) => {
    const adapter = create(args)
    return {
      ...adapter,
      sendEmail: (message) => {
        const msg = message as { html?: unknown; text?: unknown }
        const withText =
          !msg.text && typeof msg.html === 'string' ? { ...message, text: htmlToText(msg.html) } : message
        return adapter.sendEmail(withText)
      },
    }
  })
}
