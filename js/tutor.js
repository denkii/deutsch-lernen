// Talking to the AI tutor. Chats stay on this device; the server only counts how many questions were asked.
import { client, store } from './store.js'
import { SUPABASE_URL, SUPABASE_KEY } from './config.js'
import { levels } from '../data/index.js'
import { currentLesson, lessonTopic } from './topic.js'

const KEEP = 40, SEND = 12, SEND_CHARS = 9000
const key = id => `deutsch-lernen:chat:${id}`

export function loadChats(id) {
  try { const c = JSON.parse(localStorage.getItem(key(id))); return c && typeof c === 'object' && !Array.isArray(c) ? c : {} } catch { return {} }
}
export function saveChats(id, chats) {
  const kept = Object.fromEntries(Object.entries(chats).map(([m, list]) => [m, list.slice(-KEEP)]))
  try { localStorage.setItem(key(id), JSON.stringify(kept)) } catch { /* full or blocked: the chat lasts until the page is closed */ }
}

// The end of the chat that fits into one request, starting with something the learner said.
export function toSend(messages) {
  const out = []
  let size = 0
  for (const m of messages.slice(-SEND).reverse()) {
    size += m.content.length
    if (out.length && size > SEND_CHARS) break
    out.unshift({ role: m.role, content: m.content })
  }
  while (out.length > 1 && out[0].role !== 'user') out.shift()
  return out
}

// Asks, and calls onText with the answer so far. Returns { text } or { code } with the reason why not:
// signed_out, not_configured, limit, busy, bad_request, offline, stopped
// Without a page of its own to talk about, the tutor knows the lesson she is on.
const myTopic = () => { const c = currentLesson(store.state, levels); return c ? lessonTopic(c.lesson, c.level) : '' }

export async function ask({ mode, messages, level = store.state.profile.level, topic = '', scenario }, { onText, signal } = {}) {
  if (!store.user || !client) return { code: 'signed_out' }
  let text = ''
  try {
    const { data } = await client.auth.getSession()
    const res = await fetch(`${SUPABASE_URL}/functions/v1/tutor`, {
      method: 'POST', signal, headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${data?.session?.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode, level, topic: topic || myTopic(), scenario, messages: toSend(messages) }),
    })
    if (!res.ok) return { code: res.status === 401 ? 'signed_out' : (await res.json().catch(() => null))?.code ?? 'busy' }
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      text += value; onText?.(text)
    }
    return text.trim() ? { text: text.trim() } : { code: 'busy' }
  } catch (e) {
    if (e?.name === 'AbortError') return { code: 'stopped', text: text.trim() }
    console.warn('tutor', e?.message)
    return { code: 'offline' }
  }
}
export const WHY = {
  signed_out: 'Sign in to talk to the tutor.',
  not_configured: 'The tutor is not switched on yet.',
  limit: 'That was question 150 for today. The tutor is back tomorrow.',
  busy: 'The tutor has too much to do right now. Try again in a minute.',
  offline: 'No connection to the tutor. Check the internet and try again.',
  bad_request: 'This message is too long. Send a shorter one.',
}

// The few marks an answer may use: paragraphs, "- " lists, **bold**. Everything else stays plain text.
export function blocks(text) {
  const out = []
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const line = raw.trim().replace(/(^|[^*\w])\*([^*\s][^*]*)\*(?![*\w])/g, '$1$2'), item = line.match(/^(?:[-*•]|\d+[.)])\s+(.*)$/)
    if (!line) { out.push(null); continue }
    const last = out.at(-1), type = item ? 'ul' : line.startsWith('✎') ? 'fix' : 'p'
    const parts = (item ? item[1] : line.replace(/^#+\s*/, '').replace(/^✎\s*/, '')).split(/\*\*(.+?)\*\*/).map((t, i) => ({ t: t.replace(/\*\*/g, ''), b: i % 2 === 1 })).filter(p => p.t)
    if (last?.type === type && type !== 'fix') last.lines.push(parts)
    else out.push({ type, lines: [parts] })
  }
  return out.filter(Boolean)
}
export const spoken = text => text.split('\n').filter(l => !l.trim().startsWith('✎')).join(' ').replace(/\*\*/g, '').trim()

// The teacher's version comes in two parts with "---" between them.
export function splitCorrection(text) {
  const [fixed, ...rest] = text.split(/\n\s*-{3,}\s*(?:\n|$)/)
  return { corrected: fixed.replace(/\*\*/g, '').trim(), comment: rest.join('\n').replace(/\*\*/g, '').trim() }
}

// The scenes of the voice call and of the role play tab, in the order of the server's list.
export const ROLES = [
  { id: 'baeckerei', name: 'In der Bäckerei', en: 'At the bakery' },
  { id: 'arzt', name: 'Beim Arzt', en: 'At the doctor' },
  { id: 'wohnung', name: 'Wohnung ansehen', en: 'Viewing a flat' },
  { id: 'vorstellung', name: 'Vorstellungs\u00adgespräch', en: 'Job interview' },
  { id: 'restaurant', name: 'Im Restaurant', en: 'At a restaurant' },
  { id: 'bahnhof', name: 'Am Bahnhof', en: 'At the station' },
  { id: 'smalltalk', name: 'Smalltalk', en: 'Small talk' },
  { id: 'thema', name: 'Über mein Lernthema', en: 'About my current lesson' },
]

// "✎ wrong → right | why" and "+ word | English" lines after a call; anything else is left out.
export function parseSummary(text) {
  const fixes = [], words = []
  for (const raw of String(text).split('\n')) {
    const line = raw.replace(/\*\*/g, '').trim()
    const fix = line.match(/^✎\s*(.+?)\s*(?:→|->)\s*(.+?)\s*(?:\|\s*(.*))?$/)
    if (fix) { fixes.push({ wrong: fix[1], right: fix[2], why: (fix[3] ?? '').trim() }); continue }
    const word = line.match(/^\+\s*(.+?)\s*\|\s*(.+)$/)
    if (word) words.push({ de: word[1], en: word[2].trim() })
  }
  return { fixes, words }
}
