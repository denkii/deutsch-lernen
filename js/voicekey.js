// Which sentence is read with which voice, and the name of its recording.
const SPEAKERS = ['A', 'B', 'C']
// Lines may start with "A: ", "B: " or "C: "; each sentence becomes one part.
export function speechParts(lines) {
  const out = []
  for (const line of [lines].flat()) {
    if (typeof line !== 'string') continue
    const m = line.match(/^([ABC]): (.*)$/s), speaker = m ? SPEAKERS.indexOf(m[1]) : 0
    for (const part of (m ? m[2] : line).match(/[^.!?…]+[.!?…]*[“"]?\s*/g) ?? []) {
      const text = part.replace(/\s+/g, ' ').trim()
      if (text) out.push({ text, speaker })
    }
  }
  return out
}
export function voiceKey(text, speaker = 0) {
  const s = `${speaker}|${text}`
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 }
  return h.toString(36).padStart(7, '0')
}
