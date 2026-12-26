// Small ticks and tones that answer a tap. Both can be switched off on the page "Make it yours".
// iPhones only allow the system tick of a switch, so a hidden one is flipped inside the tap.
const KEY = 'deutsch-lernen:feel'
const store = () => { try { return globalThis.localStorage } catch { return null } }

export function getFeel(storage = store()) {
  let saved = {}
  try { saved = JSON.parse(storage?.getItem(KEY)) || {} } catch { /* broken or blocked storage keeps the defaults */ }
  return { haptics: saved.haptics !== false, sounds: saved.sounds !== false }
}

export function setFeel(patch, storage = store()) {
  const next = { ...getFeel(storage), ...patch }
  try { storage?.setItem(KEY, JSON.stringify(next)) } catch { /* not saved, still used for this visit */ }
  return next
}

const isIos = nav => /iPhone|iPad|iPod/.test(nav?.userAgent ?? '') || (nav?.platform === 'MacIntel' && nav?.maxTouchPoints > 1)
let knob = null

export function tap({ doc = globalThis.document, nav = globalThis.navigator, feel = getFeel(), ios = isIos(nav) } = {}) {
  if (!feel.haptics) return false
  if (ios && doc) {
    if (!knob) {
      knob = doc.createElement('label')
      knob.setAttribute('aria-hidden', 'true'); knob.className = 'haptic'
      const box = doc.createElement('input'); box.type = 'checkbox'; box.setAttribute('switch', ''); box.tabIndex = -1
      knob.append(box); doc.body.append(knob)
    }
    knob.click()
  } else nav?.vibrate?.(8)
  return true
}

// Notes as frequency (Hz), start and length in seconds.
const SONGS = {
  tap: [[1200, 0, 0.025]],
  right: [[660, 0, 0.09], [990, 0.08, 0.16]],
  wrong: [[330, 0, 0.1], [247, 0.1, 0.2]],
  done: [[523, 0, 0.1], [659, 0.1, 0.1], [784, 0.2, 0.1], [1047, 0.3, 0.3]]
}
export const tones = kind => (SONGS[kind] ?? []).map(([f, at, len]) => ({ f, at, len }))

let ctx = null
export function cue(kind, feel = getFeel()) {
  if (!feel.sounds) return false
  const Ctx = globalThis.AudioContext ?? globalThis.webkitAudioContext
  if (!Ctx) return false
  try {
    if (globalThis.navigator?.audioSession) navigator.audioSession.type = 'ambient' // the silent switch mutes these
    ctx ??= new Ctx()
    if (ctx.state === 'suspended') ctx.resume()
    const now = ctx.currentTime + 0.01
    for (const { f, at, len } of tones(kind)) {
      const osc = ctx.createOscillator(), gain = ctx.createGain()
      osc.type = 'sine'; osc.frequency.value = f
      gain.gain.setValueAtTime(0.0001, now + at)
      gain.gain.exponentialRampToValueAtTime(0.08, now + at + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + at + len)
      osc.connect(gain).connect(ctx.destination); osc.start(now + at); osc.stop(now + at + len + 0.02)
    }
    // Back to normal afterwards: a call needs the microphone and the loudspeaker, which "ambient" does not allow.
    const end = Math.max(...tones(kind).map(t => t.at + t.len)) * 1000 + 150
    if (globalThis.navigator?.audioSession) setTimeout(() => { navigator.audioSession.type = 'auto' }, end)
    return true
  } catch { return false }
}
