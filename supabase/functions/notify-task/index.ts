// Tells learners by email about a new task. Only admins get through, and the addresses
// and texts come from the database, so the caller cannot choose who is written to.
import { createClient } from 'npm:@supabase/supabase-js@2.120.1'
import { cors, escape, mailReady, reply, sendMail } from '../_shared/mail.ts'

const SITE = 'https://denkii.github.io/deutsch-lernen/'
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
type Task = { id: string; email: string; name: string | null; title: string; note: string; due: string | null }

const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const lines = (s: string) => escape(s).replace(/\r?\n/g, '<br>')
const html = (t: Task, remind: boolean) => `<div style="font:16px/1.5 sans-serif;color:#14202b;max-width:34rem">
<p>Hallo${t.name ? ` ${escape(t.name)}` : ''}!</p>
<p>${remind ? 'A German task is still waiting for you:' : 'You have a new German task:'}</p>
<p style="font-size:20px;font-weight:bold;margin:0 0 8px">${escape(t.title)}</p>
${!t.due ? '' : t.due < new Date().toISOString().slice(0, 10) ? `<p>It was due on ${day(t.due)}.</p>` : `<p>Please finish it by ${day(t.due)}.</p>`}
${t.note ? `<p style="border-left:4px solid #ffc914;padding-left:12px">${lines(t.note)}</p>` : ''}
<p><a href="${SITE}#/task/${t.id}" style="display:inline-block;background:#ffc914;color:#14202b;font-weight:bold;padding:12px 22px;border-radius:8px;text-decoration:none">Open the task</a></p>
<p>Viel Erfolg!</p></div>`

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply(405, 'method')

  const auth = req.headers.get('Authorization') ?? ''
  const apikey = req.headers.get('apikey') ?? Deno.env.get('SUPABASE_ANON_KEY') ?? ''
  const db = createClient(Deno.env.get('SUPABASE_URL')!, apikey, { auth: { persistSession: false }, global: { headers: { Authorization: auth } } })

  const body = await req.json().catch(() => null)
  const ids = body?.ids, remind = body?.remind === true
  if (!Array.isArray(ids) || !ids.length || ids.length > 50 || !ids.every((x) => typeof x === 'string' && UUID.test(x))) return reply(400, 'bad_request')
  const { data, error } = await db.rpc('task_mail', { p_ids: ids })
  if (error) return error.code === '42501' ? reply(403, 'not_admin') : (console.error('task_mail', error), reply(500, 'mail_failed'))
  if (!mailReady()) return reply(503, 'not_configured')

  let sent = 0
  for (const t of data as Task[]) {
    if (!await sendMail({ to: t.email, subject: `${remind ? 'Reminder' : 'New German task'}: ${t.title}`, html: html(t, remind) })) continue
    sent++
    const { error } = await db.rpc('task_mailed', { p_id: t.id })
    if (error) console.error('task_mailed', error)
  }
  return sent === ids.length ? reply(200, 'sent', { sent }) : reply(502, 'mail_failed', { sent })
})
