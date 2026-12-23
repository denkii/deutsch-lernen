// Free text messages, sent by the admin's own iPhone.
// POST (admin, signed in): puts a text for one learner, a test number or new tasks into the queue,
//   then emails the admin; that email starts the shortcut on the iPhone.
// GET ?key=… (the shortcut): hands out the waiting texts once. Only the hash of the key is stored.
import { createClient } from 'npm:@supabase/supabase-js@2.120.1'
import { cors, mailReady, reply, sendMail } from '../_shared/mail.ts'

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const PHONE = /^\+[1-9]\d{6,14}$/
export const SUBJECT = 'D Learning SMS'
const url = Deno.env.get('SUPABASE_URL')!

async function sha256(s: string) {
  const sum = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(sum)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

async function hand(req: Request) {
  const key = new URL(req.url).searchParams.get('key') ?? ''
  if (key.length < 20 || key.length > 100) return json(403, { texts: [] })
  const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data, error } = await db.rpc('take_texts', { p_hash: await sha256(key) })
  if (error) { console.error('take_texts', error); return json(500, { texts: [] }) }
  const texts = (data as { phone: string; body: string }[]).map((t) => ({ to: t.phone, text: t.body }))
  return json(200, { count: texts.length, texts })
}

async function queue(req: Request) {
  const db = createClient(url, req.headers.get('apikey') ?? Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
    auth: { persistSession: false }, global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const body = await req.json().catch(() => null)
  const info = await db.rpc('text_relay_info')
  if (info.error) return info.error.code === '42501' ? reply(403, 'not_admin') : (console.error('text_relay_info', info.error), reply(500, 'failed'))
  const relay = (info.data as { ready: boolean; email: string | null }[])[0]
  if (!relay?.ready || !relay.email) return reply(409, 'not_set_up')

  let res
  if (Array.isArray(body?.ids)) {
    const ids = body.ids
    if (!ids.length || ids.length > 50 || !ids.every((x: unknown) => typeof x === 'string' && UUID.test(x))) return reply(400, 'bad_request')
    res = await db.rpc('queue_task_texts', { p_ids: ids, p_remind: body.remind === true })
  } else {
    const text = typeof body?.text === 'string' ? body.text.trim() : ''
    const user = typeof body?.user === 'string' && UUID.test(body.user) ? body.user : null
    const phone = typeof body?.phone === 'string' && PHONE.test(body.phone) ? body.phone : null
    if (!text || text.length > 300 || (!user === !phone)) return reply(400, 'bad_request')
    res = await db.rpc('queue_text', { p_user: user, p_phone: phone, p_body: text })
  }
  if (res.error) return res.error.code === '42501' ? reply(403, 'not_admin') : (console.error('queue', res.error), reply(500, 'failed'))
  const queued = res.data as number
  if (!queued) return reply(200, 'no_phone', { queued })
  if (!mailReady()) return reply(503, 'not_configured', { queued })
  const ok = await sendMail({ to: relay.email, subject: SUBJECT, html: `<p style="font:16px/1.5 sans-serif">${queued === 1 ? 'One text message is' : `${queued} text messages are`} waiting. Your iPhone sends ${queued === 1 ? 'it' : 'them'} now.</p>` })
  return ok ? reply(200, 'queued', { queued }) : reply(502, 'mail_failed', { queued })
}

Deno.serve((req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method === 'GET') return hand(req)
  if (req.method === 'POST') return queue(req)
  return reply(405, 'method')
})
