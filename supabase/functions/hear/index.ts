// Turns a short recording into text, so the learner sees which words were understood.
// The recording is passed on to the speech service and not stored here. The database counts and limits the use.
import { createClient } from 'npm:@supabase/supabase-js@2.120.1'
import { cors, reply } from '../_shared/mail.ts'

const env = (k: string) => Deno.env.get(k)?.trim()
const URL_ = env('AI_HEAR_URL') || 'https://api.groq.com/openai/v1/audio/transcriptions'
const MODEL = env('AI_HEAR_MODEL') || 'whisper-large-v3-turbo'
const TYPES: Record<string, string> = { 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/wav': 'wav' }
const MAX = 3_000_000

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply(405, 'method')
  const type = (req.headers.get('Content-Type') ?? '').split(';')[0].trim()
  if (!TYPES[type] || Number(req.headers.get('Content-Length') ?? 0) > MAX) return reply(400, 'bad_request')

  const auth = req.headers.get('Authorization') ?? ''
  const apikey = req.headers.get('apikey') ?? Deno.env.get('SUPABASE_ANON_KEY') ?? ''
  const db = createClient(Deno.env.get('SUPABASE_URL')!, apikey, { auth: { persistSession: false }, global: { headers: { Authorization: auth } } })
  const { data: free, error } = await db.rpc('hear_take')
  if (error) return reply(401, 'signed_out')
  if (!free) return reply(429, 'limit')
  const key = env('AI_KEY')
  if (!key) return reply(503, 'not_configured')

  const audio = await req.arrayBuffer()
  if (audio.byteLength < 500 || audio.byteLength > MAX) return reply(400, 'bad_request')
  const form = new FormData()
  form.set('file', new Blob([audio], { type }), `speech.${TYPES[type]}`)
  form.set('model', MODEL)
  form.set('language', new URL(req.url).searchParams.get('lang') === 'mk' ? 'mk' : 'de')
  form.set('temperature', '0')
  form.set('response_format', 'json')
  try {
    const res = await fetch(URL_, { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form })
    if (res.ok) return reply(200, 'ok', { text: String((await res.json()).text ?? '').trim().slice(0, 2000) })
    console.error('speech service', res.status, (await res.text()).slice(0, 300))
    return reply(503, res.status === 401 ? 'not_configured' : 'busy')
  } catch (e) { console.error('speech service', String(e)); return reply(503, 'busy') }
})
