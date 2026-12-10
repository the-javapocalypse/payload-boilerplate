import type { Payload } from 'payload'

/**
 * Sends mail without ever throwing: a broken mail server must not fail the request that triggered
 * it. Logs the error message only (never the SMTP credentials or the message body).
 */
export async function sendEmailSafely(
  payload: Payload,
  message: { html?: string; subject: string; text?: string; to: string },
): Promise<boolean> {
  try {
    await payload.sendEmail(message)
    return true
  } catch (err) {
    payload.logger.error(`Email "${message.subject}" could not be sent: ${err instanceof Error ? err.message : 'unknown error'}`)
    return false
  }
}
