// Reads German and Macedonian aloud: course sentences from recordings where there are some, everything else
// with the voices on the device.
import { speechParts, voiceKey } from './voicekey.js'
import { langOf } from './script.js'
import { course } from '../data/index.js'
import { KEYS } from '../data/voice.js'
const synth = globalThis.speechSynthesis
const recorded = new Set(KEYS.split(' ').filter(Boolean))
export const hasRecording = (text, speaker = 0) => recorded.has(voiceKey(text, speaker))
let voices = { de: [], mk: [] }, run = 0
// Standard German first, then the better-sounding voices
const rank = v => (/^de[-_]DE/i.test(v.lang) ? 2 : 0) + (/natural|premium|enhanced|google|siri/i.test(v.name) ? 1 : 0)
function load() {
  const all = synth?.getVoices() ?? []
  for (const id of ['de', 'mk']) voices[id] = all.filter(v => new RegExp(`^${id}([-_]|$)`, 'i').test(v.lang)).sort((a, b) => rank(b) - rank(a))
}
load()
// Browsers load their voices a moment late, so the "no voice" note may have to go again.
synth?.addEventListener?.('voiceschanged', () => { load(); if (hasLiveVoice()) document.querySelectorAll('.voice-note').forEach(n => n.remove()); showSound() })
// Buttons that could not play anything stay hidden.
export const showSound = () => { document.documentElement.dataset.sound = hasVoice() ? 'on' : 'off' }

// A voice on the device, for text that was never recorded (the tutor's answers)
export const hasLiveVoice = (id = course) => { if (!voices[id].length) load(); return voices[id].length > 0 }
// Course texts also play from the recordings
export const hasVoice = () => hasLiveVoice() || recorded.size > 0
// Macedonian that nobody recorded, such as a word list of the teacher, stays silent on most devices.
export const canSay = text => langOf([text].flat().join(' ')) !== 'mk' || hasLiveVoice('mk') || speechParts(text).every(p => recorded.has(voiceKey(p.text, p.speaker)))
let clip = null, player = null, ending = null
export function stop() { run++; synth?.cancel(); clip?.pause(); player?.pause(); ending?.() }
// One audio element for all recordings: iPhones let it play again once a tap has started it.
function playRecording(key, rate) {
  return new Promise(resolve => {
    player ??= new Audio()
    const done = ok => { ending = null; player.onended = player.onerror = null; resolve(ok) }
    ending = () => done(true)
    player.onended = () => done(true); player.onerror = () => done(false)
    player.src = `voice/${key}.mp3`; player.playbackRate = Math.min(1.2, Math.max(0.5, rate / 0.95)); player.preservesPitch = true
    player.play().catch(() => done(false))
  })
}
export function playUrl(url) { stop(); clip = new Audio(url); return clip.play() }

const CODE = { de: 'de-DE', mk: 'mk-MK' }
function say(text, speaker, rate) {
  return new Promise(resolve => {
    const u = new SpeechSynthesisUtterance(text)
    const mine = voices[langOf(text)]
    u.lang = CODE[langOf(text)]; u.rate = rate
    if (mine.length) u.voice = mine[speaker % mine.length]
    if (mine.length < 2) u.pitch = [1, 1.3, 0.75][speaker]
    u.onend = u.onerror = resolve
    synth.speak(u)
  })
}
// lines may start with "A: ", "B: " or "C: "; each speaker gets an own voice or pitch
export async function speak(lines, rate = 0.95) {
  stop()
  const mine = run
  for (const { text, speaker } of speechParts(lines)) {
    if (mine !== run) return
    const key = voiceKey(text, speaker)
    if (recorded.has(key) && await playRecording(key, rate)) continue
    if (mine !== run) return
    if (!synth || !canSay(text)) continue
    await say(text, speaker, rate)
  }
}

// For the call: one sentence, and a promise that always ends — on the end of speech, an error,
// or a timeout in case the browser forgets to say it is done. Without a voice for the language it ends at once.
export function sayNow(text, { timeout = 400 + 90 * String(text).length, rate = 0.95 } = {}) {
  if (!synth || !hasLiveVoice(langOf(text)) || !String(text).trim()) return Promise.resolve()
  return new Promise(resolve => {
    const done = () => { clearTimeout(timer); resolve() }
    const timer = setTimeout(done, timeout)
    const u = new SpeechSynthesisUtterance(text)
    u.lang = CODE[langOf(text)]; u.rate = rate; u.voice = voices[langOf(text)][0]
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
