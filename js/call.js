// The voice call: notice when she has finished speaking, and cut the tutor's answer into sentences to read aloud.
import { TYPES, WHY_NOT } from './record.js'
import { WHY } from './tutor.js'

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
// ctx: an AudioContext opened during a tap (iPhones keep one made later silent); it stays open for the next turn.
export async function listenTurn({ onLevel, signal, ctx: shared } = {}) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
  const Ctx = globalThis.AudioContext ?? globalThis.webkitAudioContext
  const ctx = shared ?? new Ctx(), meter = ctx.createAnalyser()
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  meter.fftSize = 1024
  const source = ctx.createMediaStreamSource(stream)
  source.connect(meter)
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
        stream.getTracks().forEach(t => t.stop()); source.disconnect()
        if (!shared) ctx.close().catch(() => {})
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

// The call as a state machine, so its rules can be tested: the microphone is open only while she may speak,
// never while the tutor talks (iPhones would play the voice quietly through the earpiece).
const QUIET = 'The call ended because it was quiet. Are you still there? Call again whenever you like.'
const WHY_CALL = { ...WHY, mic: WHY_NOT.NotAllowedError, no_mic: WHY_NOT.NotFoundError }
export const callStart = () => ({ phase: 'pick', mic: 'closed', muted: false, transcript: [], answer: '', done: false, silences: 0, hint: '', message: '' })

export function callStep(s, e) {
  if (s.phase === 'ended') return s
  const t = { ...s }
  const her = text => Object.assign(t, { phase: 'thinking', transcript: [...s.transcript, { role: 'user', text }], answer: '', done: false, silences: 0, hint: '' })
  switch (e.type) {
    case 'error': Object.assign(t, { phase: 'ended', message: WHY_CALL[e.code] ?? WHY.busy }); break
    case 'hangup': Object.assign(t, { phase: 'ended', message: '' }); break
    case 'mute': t.muted = !s.muted; break
    case 'start': if (s.phase === 'pick') Object.assign(t, { phase: 'thinking', transcript: [], answer: '', done: false }); break
    case 'recorded': if (s.phase === 'listening') t.phase = 'hearing'; break
    case 'heard':
      if (s.phase !== 'listening' && s.phase !== 'hearing') break
      if (String(e.text ?? '').trim()) her(e.text.trim())
      else Object.assign(t, { phase: 'listening', hint: 'I did not catch that. Say it again, or type it.' })
      break
    case 'typed': if (['listening', 'hearing', 'speaking'].includes(s.phase) && String(e.text ?? '').trim()) her(e.text.trim()); break
    case 'silent':
      if (s.phase !== 'listening') break
      t.silences = s.silences + 1
      if (t.silences >= 2) Object.assign(t, { phase: 'ended', message: QUIET })
      else t.hint = 'Are you still there? Say something, or type it.'
      break
    case 'answerText': if (s.phase === 'thinking' || s.phase === 'speaking') Object.assign(t, { phase: 'speaking', answer: e.text }); break
    case 'answerDone':
      if (s.phase === 'thinking' || s.phase === 'speaking') Object.assign(t, { phase: 'speaking', answer: e.text, done: true, transcript: [...s.transcript, { role: 'assistant', text: e.text }] })
      break
    case 'spoke': if (s.phase === 'speaking' && s.done) Object.assign(t, { phase: 'listening', answer: '', done: false, hint: '' }); break
  }
  t.mic = t.phase === 'listening' && !t.muted ? 'open' : 'closed'
  return t
}
