import type { EmailSettings } from './adapter'

type FormEmail = { from: string }

/**
 * Form notifications are sent by the form builder plugin through `payload.sendEmail`. Replace the
 * per-form "From" with the site's configured sender so SPF/DKIM line up; the visitor's address
 * stays reachable through Reply-To (the plugin falls back to the form's From when it is empty).
 */
export const withConfiguredSender =
  (settings: Pick<EmailSettings, 'fromAddress' | 'fromName'>) =>
  <T extends FormEmail>(emails: T[]): T[] =>
    emails.map((email) => ({
      ...email,
      from: `"${settings.fromName.replace(/["\\]/g, '')}" <${settings.fromAddress}>`,
    }))
