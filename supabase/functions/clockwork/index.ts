// Called by the database when something is due: news and the weekly report for admins by email,
// and reminders on the learners' phones. Whoever calls needs the password the database keeps in its vault.
import { createClient } from 'npm:@supabase/supabase-js@2.120.1'
import { mailReady, reply, sendMail } from '../_shared/mail.ts'
import { newVapid, push } from '../_shared/push.ts'
import { type Jobs, newsMail, reminder, SITE, weekMail } from './texts.ts'

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply(405, 'method')
  const secret = req.headers.get('x-clock') ?? ''
  if (!/^[0-9a-f]{64}$/.test(secret)) return reply(403, 'forbidden')
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data, error } = await db.rpc('clock_jobs', { p_secret: secret })
  if (error) return error.code === '42501' ? reply(403, 'forbidden') : (console.error('clock_jobs', error), reply(500, 'failed'))
  const jobs = data as Jobs, made = jobs.vapid ? null : await newVapid()

  const mailAll = async (to: string[], mail: { subject: string; html: string }) => (await Promise.all(to.map((email) => sendMail({ to: email, ...mail })))).every(Boolean)
  let news: number[] = [], weekly = false
  if (jobs.news.length) {
    const to = jobs.admins.filter((a) => a.news).map((a) => a.email)
    if (!to.length || (mailReady() && await mailAll(to, newsMail(jobs.news)))) news = jobs.news.map((n) => n.id)
  }
  if (jobs.week) {
    const to = jobs.admins.filter((a) => a.weekly).map((a) => a.email)
    weekly = !to.length || (mailReady() && await mailAll(to, weekMail(jobs.week)))
  }
  const results = jobs.vapid ? await Promise.all(jobs.push.map((r) => push(r, reminder(r), jobs.vapid!, SITE))) : []
  const gone = jobs.push.filter((_, i) => results[i] === 'gone').map((r) => r.endpoint)
  const done = await db.rpc('clock_done', { p_secret: secret, p_news: news, p_gone: gone, p_weekly: weekly, p_vapid: made })
  if (done.error) { console.error('clock_done', done.error); return reply(500, 'failed') }
  return reply(200, 'ok', { news: news.length, reminders: results.filter((r) => r === 'sent').length, gone: gone.length, weekly })
})
