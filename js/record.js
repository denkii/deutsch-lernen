// Recording with the microphone, and turning a recording into text.
import { client, store } from './store.js'
import { SUPABASE_URL, SUPABASE_KEY } from './config.js'
import { stop as quiet } from './speech.js'

export const TYPES = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']
export const canRecord = () => !!(navigator.mediaDevices?.getUserMedia && globalThis.MediaRecorder)

// Resolves once the microphone runs. finish() gives { blob, type, ms }; cancel() throws the recording away.
export async function record({ max = 60, onLimit } = {}) {
  quiet()
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
  const mimeType = TYPES.find(t => MediaRecorder.isTypeSupported(t))
  const rec = new MediaRecorder(stream, { ...(mimeType && { mimeType }), audioBitsPerSecond: 48000 })
  const parts = [], start = Date.now()
  rec.ondataavailable = e => { if (e.data.size) parts.push(e.data) }
  const ended = new Promise(resolve => { rec.onstop = resolve })
  rec.start()
  const timer = setTimeout(() => onLimit?.(), max * 1000)
  const end = async () => { clearTimeout(timer); if (rec.state !== 'inactive') rec.stop(); await ended; stream.getTracks().forEach(t => t.stop()) }
  return {
    async finish() { await end(); const type = (rec.mimeType || mimeType || 'audio/webm').split(';')[0]; return { blob: new Blob(parts, { type }), type, ms: Date.now() - start } },
    cancel: () => end().catch(() => {}),
  }
}
export const WHY_NOT = {
  NotAllowedError: 'The microphone is not allowed. Allow it for this site in your browser or phone settings, then try again.',
  NotFoundError: 'No microphone was found on this device.',
  signed_out: 'Sign in, so your words can be checked.',
  not_configured: 'Checking your words is not switched on yet. You can still listen to yourself.',
  limit: 'You have used all recordings for today. Tomorrow you can go on.',
  busy: 'Too much to do right now. Try again in a minute.',
  offline: 'No connection. Check the internet and try again.',
  bad_request: 'That was too short or too long. Try again.',
}

// { text } or { code } with the reason why not
export async function hear({ blob, type, lang = 'de' }) {
  if (!store.user || !client) return { code: 'signed_out' }
  try {
    const { data } = await client.auth.getSession()
    const res = await fetch(`${SUPABASE_URL}/functions/v1/hear?lang=${lang}`, { method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${data?.session?.access_token}`, 'Content-Type': type }, body: blob })
    const body = await res.json().catch(() => null)
    return res.ok ? { text: body?.text ?? '' } : { code: res.status === 401 ? 'signed_out' : body?.code ?? 'busy' }
  } catch (e) { console.warn('hear', e?.message); return { code: 'offline' } }
}
