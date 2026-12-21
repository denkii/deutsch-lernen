// Reads German aloud with the voices already on the device.
const synth = globalThis.speechSynthesis
let voices = [], run = 0
// Standard German first, then the better-sounding voices
const rank = v => (/^de[-_]DE/i.test(v.lang) ? 2 : 0) + (/natural|premium|enhanced|google|siri/i.test(v.name) ? 1 : 0)
function load() {
  voices = (synth?.getVoices() ?? []).filter(v => /^de([-_]|$)/i.test(v.lang))
    .sort((a, b) => rank(b) - rank(a))
}
load()
// Browsers load their voices a moment late, so the "no voice" note may have to go again.
synth?.addEventListener?.('voiceschanged', () => { load(); if (voices.length) document.querySelectorAll('.voice-note').forEach(n => n.remove()) })

export const hasVoice = () => { if (!voices.length) load(); return voices.length > 0 }
let clip = null
export function stop() { run++; synth?.cancel(); clip?.pause() }
export function playUrl(url) { stop(); clip = new Audio(url); return clip.play() }

const SPEAKERS = ['A', 'B', 'C']
function say(text, speaker, rate) {
  return new Promise(resolve => {
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'de-DE'; u.rate = rate
    if (voices.length) u.voice = voices[speaker % voices.length]
    if (voices.length < 2) u.pitch = [1, 1.3, 0.75][speaker]
    u.onend = u.onerror = resolve
    synth.speak(u)
  })
}
// lines may start with "A: ", "B: " or "C: "; each speaker gets an own voice or pitch
export async function speak(lines, rate = 0.95) {
  if (!synth) return
  stop()
  const mine = run
  for (const line of [lines].flat()) {
    const m = line.match(/^([ABC]): (.*)$/s)
    for (const part of (m ? m[2] : line).match(/[^.!?…]+[.!?…]*[“"]?\s*/g) ?? []) {
      if (mine !== run) return
      if (part.trim()) await say(part.trim(), m ? SPEAKERS.indexOf(m[1]) : 0, rate)
    }
  }
}

// For the call: one sentence, and a promise that always ends — on the end of speech, an error,
// or a timeout in case the browser forgets to say it is done. Without a German voice it ends at once.
export function sayNow(text, { timeout = 400 + 90 * String(text).length, rate = 0.95 } = {}) {
  if (!synth || !hasVoice() || !String(text).trim()) return Promise.resolve()
  return new Promise(resolve => {
    const done = () => { clearTimeout(timer); resolve() }
    const timer = setTimeout(done, timeout)
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'de-DE'; u.rate = rate; u.voice = voices[0]
    u.onend = u.onerror = done
    synth.speak(u)
  })
}
// iPhones only speak after a tap; an empty sentence inside the tap opens the way for later ones.
export function unlockSpeech() {
  if (!synth) return
  const u = new SpeechSynthesisUtterance(' ')
  u.volume = 0; u.lang = 'de-DE'
  synth.speak(u)
}
