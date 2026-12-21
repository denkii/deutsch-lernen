// The voice call: notice when she has finished speaking, and cut the tutor's answer into sentences to read aloud.
import { TYPES } from './record.js'

// Listening, one small step at a time. Pure, so it can be tested without a microphone.
// calibrate: the first 300 ms measure the room; wait: for her voice; speech: she talks; done: she stopped (or never began).
export const vadStart = () => ({ phase: 'calibrate', floor: 0, sum: 0, n: 0, above: 0, loud: 0, quiet: 0, waited: 0, total: 0 })
const START = 150, STOP = 1200, CALIBRATE = 300, NOBODY = 8000, LONGEST = 30000

export function vadStep(s, rms, dt) {
  if (s.phase === 'done') return s
  const t = { ...s, total: s.total + dt }
  if (t.total >= LONGEST) return { ...t, phase: 'done', silent: t.loud === 0 }
  if (t.phase === 'calibrate') {
    t.sum += rms; t.n += 1
    if (t.total >= CALIBRATE) { t.floor = t.sum / t.n; t.phase = 'wait' }
    return t
  }
  const loud = rms > Math.max(0.015, t.floor * 3)
  if (t.phase === 'wait') {
    t.waited += dt
    t.above = loud ? t.above + dt : 0
    if (t.above >= START) return { ...t, phase: 'speech', loud: t.above, quiet: 0 }
    if (t.waited >= NOBODY) return { ...t, phase: 'done', silent: true }
    return t
  }
  if (loud) { t.loud += dt; t.quiet = 0 } else t.quiet += dt
  if (t.quiet >= STOP) t.phase = 'done'
  return t
}

// Whole sentences from the start of a growing answer. "z. B.", "Nr." and "am 3. Mai" do not end a sentence.
const SHORT = /(?:^|\s)(?:z|B|Nr|ca|bzw|d|h|Dr|Fr|Hr|St|inkl|evtl|ggf|Tel|vgl|usw|u|a|o|S|Str|\d+)[.]$/
export function takeSentences(buffer) {
  const done = []
  let from = 0
  for (const m of buffer.matchAll(/[.!?…]+["“”»«]?(?=\s|$)/g)) {
    const end = m.index + m[0].length, piece = buffer.slice(from, end)
    if (m[0] === '.' && SHORT.test(piece.trimEnd())) continue
    if (piece.trim()) done.push(piece.trim())
    from = end
  }
  return { done, rest: buffer.slice(from).trim() }
}

// One turn of hers: opens the microphone, records until she stops, closes it again.
// { blob, type } for hear(), { silent: true } when nobody spoke, or null when the turn was called off.
// Aborting the signal with the reason 'done' keeps what was said so far ("I'm done").
export async function listenTurn({ onLevel, signal } = {}) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
  const Ctx = globalThis.AudioContext ?? globalThis.webkitAudioContext
  const ctx = new Ctx(), meter = ctx.createAnalyser()
  meter.fftSize = 1024
  ctx.createMediaStreamSource(stream).connect(meter)
  const mimeType = TYPES.find(t => MediaRecorder.isTypeSupported(t))
  const rec = new MediaRecorder(stream, { ...(mimeType && { mimeType }), audioBitsPerSecond: 48000 })
  const parts = [], samples = new Float32Array(meter.fftSize)
  rec.ondataavailable = e => { if (e.data.size) parts.push(e.data) }
  rec.start(250)
  let s = vadStart(), last = performance.now(), timer, over = false
  return new Promise(resolve => {
    const finish = kind => {
      if (over) return
      over = true; clearInterval(timer)
      rec.onstop = () => {
        stream.getTracks().forEach(t => t.stop()); ctx.close().catch(() => {})
        const type = (rec.mimeType || mimeType || 'audio/webm').split(';')[0]
        resolve(kind === 'silent' ? { silent: true } : kind === 'keep' && parts.length ? { blob: new Blob(parts, { type }), type } : null)
      }
      if (rec.state !== 'inactive') rec.stop(); else rec.onstop()
    }
    signal?.addEventListener('abort', () => finish(signal.reason === 'done' ? 'keep' : 'drop'), { once: true })
    timer = setInterval(() => {
      meter.getFloatTimeDomainData(samples)
      let sum = 0
      for (const v of samples) sum += v * v
      const rms = Math.sqrt(sum / samples.length), now = performance.now()
      s = vadStep(s, rms, now - last); last = now
      onLevel?.(Math.min(1, rms * 9), s.phase)
      if (s.phase === 'done') finish(s.silent ? 'silent' : 'keep')
    }, 40)
    if (signal?.aborted) finish('drop')
  })
}
