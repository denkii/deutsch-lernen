// Shared by the functions that send email. Uses Brevo when its key is set, otherwise Resend.
export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
export const reply = (status: number, code: string, more: Record<string, unknown> = {}) =>
  new Response(JSON.stringify({ code, ...more }), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
export const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
export const oneLine = (s: string) => s.replace(/[\r\n]+/g, ' ')

const NAME = 'Deutsch lernen'
const env = (k: string) => Deno.env.get(k)?.trim()
export const mailReady = () => !!(env('BREVO_API_KEY') && env('MAIL_FROM')) || !!env('RESEND_API_KEY')

type Mail = { to: string; subject: string; html: string; attachment?: { name: string; content: string } }

export async function sendMail({ to, subject, html, attachment }: Mail): Promise<boolean> {
  const brevo = env('BREVO_API_KEY'), from = env('MAIL_FROM')
  const [url, headers, body] = brevo && from
    ? ['https://api.brevo.com/v3/smtp/email', { 'api-key': brevo }, {
      sender: { name: NAME, email: from }, to: [{ email: to }], subject: oneLine(subject), htmlContent: html,
      ...(attachment && { attachment: [attachment] }),
    }]
    : ['https://api.resend.com/emails', { Authorization: `Bearer ${env('RESEND_API_KEY')}` }, {
      from: env('RESULT_FROM') || `${NAME} <onboarding@resend.dev>`, to: [to], subject: oneLine(subject), html,
      ...(attachment && { attachments: [{ filename: attachment.name, content: attachment.content }] }),
    }]
  try {
    const res = await fetch(url as string, { method: 'POST', headers: { ...(headers as Record<string, string>), 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    if (!res.ok) console.error('mail provider', res.status, (await res.text()).slice(0, 500))
    return res.ok
  } catch (e) { console.error('mail provider', e); return false }
}
