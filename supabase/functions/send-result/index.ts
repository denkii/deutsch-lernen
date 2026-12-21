// Emails a test result as PDF. It only ever writes to the signed-in learner's own address,
// so nobody can use it to send mail to other people.
import { createClient } from 'npm:@supabase/supabase-js@2.120.1'
import { cors, escape, mailReady, reply, sendMail } from '../_shared/mail.ts'

const MAX_PDF = 2_000_000

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply(405, 'method')

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '')
  const apikey = req.headers.get('apikey') ?? Deno.env.get('SUPABASE_ANON_KEY') ?? ''
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, apikey, { auth: { persistSession: false } })
  const { data, error } = await supabase.auth.getUser(token)
  const user = data?.user
  if (error || !user?.email || !user.email_confirmed_at) return reply(401, 'signed_out')
  if (!mailReady()) return reply(503, 'not_configured')

  const body = await req.json().catch(() => null)
  const pdf = body?.pdf, title = String(body?.title ?? '').slice(0, 120), score = Number(body?.score)
  if (typeof pdf !== 'string' || pdf.length > MAX_PDF || !pdf.startsWith('JVBERi') || !/^[A-Za-z0-9+/=]+$/.test(pdf) || !title || !(score >= 0 && score <= 100)) return reply(400, 'bad_request')

  const sent = await sendMail({
    to: user.email,
    subject: `${title}: ${score} %`,
    html: `<p>Your test result: <strong>${escape(title)}, ${score} %</strong>.</p><p>The PDF lists your points and every mistake with the right answer. Weiter so!</p>`,
    attachment: { name: 'deutsch-testergebnis.pdf', content: pdf },
  })
  return sent ? reply(200, 'sent') : reply(502, 'mail_failed')
})
