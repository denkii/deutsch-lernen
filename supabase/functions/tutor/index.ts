// The AI tutor. Only signed-in learners get through, each with a daily limit that the database counts.
// It passes the conversation on and streams the answer back; nothing is stored here.
// Works with every service that speaks the OpenAI chat format; without AI_URL that is Groq.
import { createClient } from 'npm:@supabase/supabase-js@2.120.1'
import { cors, reply } from '../_shared/mail.ts'
import { MODES, ROLES, systemPrompt, type Mode } from './prompts.ts'

const env = (k: string) => Deno.env.get(k)?.trim()
const URL_ = env('AI_URL') || 'https://api.groq.com/openai/v1/chat/completions'
const MODELS = (env('AI_MODELS') || 'openai/gpt-oss-120b,openai/gpt-oss-20b').split(',').map((m) => m.trim())
const MAX_TOTAL = 12_000
const VISION = env('AI_VISION_MODEL') || 'meta-llama/llama-4-scout-17b-16e-instruct'
const isImage = (s: unknown) => typeof s === 'string' && s.startsWith('data:image/jpeg;base64,') && s.length <= 1_500_000 && /^[A-Za-z0-9+/=]+$/.test(s.slice(23))

type Message = { role: 'user' | 'assistant'; content: string }
const isMessage = (m: Message) => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string' && m.content.length > 0 && m.content.length <= 6500

// "data: {...}" lines become plain text.
function plainText() {
  let rest = ''
  const read = (line: string) => {
    if (!line.startsWith('data:')) return ''
    try { return JSON.parse(line.slice(5)).choices?.[0]?.delta?.content ?? '' } catch { return '' }
  }
  return new TransformStream<string, string>({
    transform(chunk, out) {
      const lines = (rest + chunk).split('\n')
      rest = lines.pop()!
      const text = lines.map(read).join('')
      if (text) out.enqueue(text)
    },
    flush(out) { const text = read(rest); if (text) out.enqueue(text) },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply(405, 'method')

  const body = await req.json().catch(() => null)
  const mode = body?.mode as Mode, messages = body?.messages as Message[]
  if (!MODES.includes(mode) || !Array.isArray(messages) || !messages.length || messages.length > 20 || !messages.every(isMessage)
    || messages.at(-1)!.role !== 'user' || messages.reduce((n, m) => n + m.content.length, 0) > MAX_TOTAL
    || (mode === 'role' && !Object.hasOwn(ROLES, String(body.scenario))) || (mode === 'photo' && !isImage(body.image))) return reply(400, 'bad_request')

  const auth = req.headers.get('Authorization') ?? ''
  const apikey = req.headers.get('apikey') ?? Deno.env.get('SUPABASE_ANON_KEY') ?? ''
  const db = createClient(Deno.env.get('SUPABASE_URL')!, apikey, { auth: { persistSession: false }, global: { headers: { Authorization: auth } } })
  const { data: free, error } = await db.rpc('tutor_take')
  if (error) return reply(401, 'signed_out')
  if (!free) return reply(429, 'limit')
  const key = env('AI_KEY')
  if (!key) return reply(503, 'not_configured')

  const system = systemPrompt(mode, String(body.level ?? ''), String(body.topic ?? '').slice(0, 1500), String(body.scenario ?? ''), body.lang === 'mk' ? 'mk' : 'de')
  let status = 0, missing = false
  const turns = messages.map(({ role, content }, i) => mode === 'photo' && i === messages.length - 1
    ? { role, content: [{ type: 'text', text: content }, { type: 'image_url', image_url: { url: body.image } }] } : { role, content })
  for (const model of mode === 'photo' ? [VISION] : MODELS) {
    try {
      const res = await fetch(URL_, {
        method: 'POST', signal: req.signal,
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model, stream: true, temperature: mode === 'talk' || mode === 'role' || mode === 'story' ? 0.8 : mode === 'summary' ? 0.2 : 0.3, max_completion_tokens: mode === 'role' ? 900 : 2500,
          ...(model.includes('gpt-oss') && { reasoning_effort: 'low', include_reasoning: false }),
          messages: [{ role: 'system', content: system }, ...turns],
        }),
      })
      if (res.ok && res.body) {
        const text = res.body.pipeThrough(new TextDecoderStream()).pipeThrough(plainText()).pipeThrough(new TextEncoderStream())
        return new Response(text, { headers: { ...cors, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } })
      }
      status = res.status
      const why = (await res.text()).slice(0, 300)
      missing ||= mode === 'photo' && (status === 404 || /model_not_found|decommissioned|does not exist/.test(why))
      console.error('ai service', model, status, why)
    } catch (e) { console.error('ai service', model, String(e)) }
  }
  return status === 401 ? reply(503, 'not_configured') : missing ? reply(503, 'photo_off') : mode === 'photo' && status === 400 ? reply(400, 'photo_bad') : reply(503, 'busy')
})
