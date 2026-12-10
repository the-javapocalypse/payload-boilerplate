import { escapeHtml } from './text'

/** Branded, table-free HTML email with inline styles (mail clients ignore stylesheets). */
export function resetPasswordEmail(input: { expiresInMinutes: number; resetUrl: string; siteTitle: string }) {
  const site = escapeHtml(input.siteTitle)
  const url = escapeHtml(input.resetUrl)
  const html = `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f4f4f2;font-family:Georgia,'Times New Roman',serif;color:#1c1c1a;">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e4e4df;border-radius:8px;padding:32px;">
<p style="margin:0 0 24px;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#6b6b63;">${site}</p>
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;">Reset your password</h1>
<p style="margin:0 0 24px;font-size:16px;line-height:1.6;">Someone asked to reset the password for your ${site} account. Use the button below to choose a new one. The link works for ${input.expiresInMinutes} minutes.</p>
<p style="margin:0 0 24px;"><a href="${url}" style="display:inline-block;background:#1c1c1a;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:6px;font-family:Arial,Helvetica,sans-serif;font-size:15px;">Choose a new password</a></p>
<p style="margin:0 0 8px;font-size:14px;line-height:1.5;color:#55554e;">If the button does not work, copy this address into your browser:</p>
<p style="margin:0 0 24px;font-size:13px;line-height:1.5;word-break:break-all;"><a href="${url}" style="color:#1c1c1a;">${url}</a></p>
<p style="margin:0;font-size:14px;line-height:1.5;color:#55554e;">If you did not ask for this, you can ignore this email. Your password stays the same.</p>
</div></body></html>`
  return { html, subject: `Reset your password for ${input.siteTitle}` }
}
