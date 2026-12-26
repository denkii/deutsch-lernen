// Calling the tutor: pick a scene, then talk (or type). Afterwards: what to fix and words to keep.
import { h, de, button, icon, toast } from '../ui.js'
import { store, keepWord, addPoints } from '../store.js'
import { levels, wordsOf, course } from '../../data/index.js'
import { ask, ROLES, roleName, WHY, parseSummary } from '../tutor.js'
import { t as tr, lang, langName } from '../lang.js'
import { canRecord, hear } from '../record.js'
import { callStart, callStep, listenTurn, takeSentences } from '../call.js'
import { sayNow, unlockSpeech, stop, hasLiveVoice as hasVoice } from '../speech.js'
import { celebrate, calm } from '../motion.js'
import { tap } from '../feel.js'

const STATE = { thinking: 'Thinking', speaking: 'Speaking', listening: 'Listening', hearing: 'Listening', ended: 'Call ended' }
let leave = null, tapped = 0, audio = null
// Called inside the tap that opens a call: iPhones allow sound and the microphone level only from a tap.
function ready() {
  tapped = Date.now(); unlockSpeech()
  const Ctx = globalThis.AudioContext ?? globalThis.webkitAudioContext
  try { audio ??= Ctx && new Ctx(); audio?.resume?.().catch(() => {}) } catch { audio = null }
  if (globalThis.navigator?.audioSession) navigator.audioSession.type = 'auto'
}
// The page is left: the microphone and the voice stop at once.
export function endCall() { leave?.(); leave = null }

// Course words by the word itself, for "Add to my words".
let known = null, knownFor = ''
function courseWord(text) {
  if (knownFor !== course) { known = new Map(); knownFor = course; for (const l of levels) for (const le of l.lessons) for (const w of wordsOf(le)) if (!known.has(w.de.toLowerCase())) known.set(w.de.toLowerCase(), w) }
  return known.get(text.trim().toLowerCase().replace(/^(еден|една|едно) /, '')) ?? null
}

export function callView(roleId) {
  const role = ROLES.find(r => r.id === roleId)
  if (role) return callScreen(role)
  const card = r => h('a', { class: r.id === 'thema' ? 'scene-card wide' : 'scene-card', href: `#/call/${r.id}`, onclick: ready }, de(roleName(r), 'strong'), h('span', { class: 'muted small' }, r.en))
  return h('div', { class: 'call-pick' },
    h('a', { class: 'back', href: '#/' }, icon('back'), 'Home'),
    h('h1', {}, 'Call your tutor'),
    h('p', { class: 'lead muted' }, `Speak ${langName()} out loud. The tutor answers${hasVoice() ? ' with its voice' : ''}, and you can type whenever you like.`),
    !store.user
      ? h('div', { class: 'panel' }, h('p', {}, 'Sign in to call the tutor.'), h('a', { class: 'btn', href: '#/account' }, 'Sign in'))
      : [
          h('a', { class: 'call-hero', href: '#/call/smalltalk', onclick: ready }, h('span', { class: 'call-hero-icon', 'aria-hidden': 'true' }, icon('phone')),
            h('span', {}, h('strong', {}, 'Just talk'), h('span', {}, 'A relaxed chat about your day, at your level.'))),
          h('h2', {}, 'Role plays'),
          h('div', { class: 'scenes' }, ['thema', 'baeckerei', 'arzt', 'wohnung', 'vorstellung', 'restaurant', 'bahnhof'].map(id => card(ROLES.find(r => r.id === id)))),
          !canRecord() && h('p', { class: 'note' }, 'This browser cannot use the microphone. You can still call and type your answers.'),
          h('p', { class: 'muted fine' }, 'The tutor is an AI and can be wrong. What you say goes to the AI service Groq in the USA as text, without your name or email. Each answer counts as one of your 150 questions a day.'),
        ])
}

function callScreen(role) {
  if (!store.user) return callView()
  let s = callStart(), listening = null, asking = null, typing = false, started = 0, clock = 0, level = 0, frame = 0
  const queue = [], voiced = hasVoice(), mic = canRecord()
  let queued = 0, talking = false
  const orb = h('div', { class: 'orb', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'))
  const state = h('p', { class: 'call-state', 'aria-live': 'polite' })
  const time = h('span', { class: 'call-time' }, '0:00')
  const lines = h('ol', { class: 'call-lines', 'aria-label': 'What was said' })
  const hint = h('p', { class: 'call-hint', role: 'status' })
  const text = h('input', { type: 'text', lang: lang(), enterkeyhint: 'send', 'aria-label': `Type your answer in ${langName()}`, placeholder: tr('write'), maxlength: '500' })
  const typeForm = h('form', { class: 'call-type', hidden: true, onsubmit: e => { e.preventDefault(); typed() } }, text, h('button', { class: 'btn send', 'aria-label': 'Send' }, icon('send')))
  const muteBtn = h('button', { type: 'button', class: 'call-btn', 'aria-pressed': 'false', onclick: () => { set({ type: 'mute' }); if (s.muted) listening?.abort('drop'); else listen() } }, icon('muted'), h('span', {}, 'Mute'))
  const doneBtn = h('button', { type: 'button', class: 'call-btn', onclick: () => listening?.abort('done') }, icon('ok'), h('span', {}, 'I’m done'))
  const typeBtn = h('button', { type: 'button', class: 'call-btn', 'aria-pressed': 'false', onclick: () => showType(!typing) }, icon('pen'), h('span', {}, 'Type'))
  const hangBtn = h('button', { type: 'button', class: 'call-btn hang', onclick: () => hangUp() }, icon('phone'), h('span', {}, 'Hang up'))
  const live = h('div', { class: 'call-live' },
    h('header', { class: 'call-top' }, h('span', {}, de(roleName(role), 'strong'), h('span', { class: 'small' }, role.en)), time),
    h('div', { class: 'call-stage' }, orb, state), lines, hint, typeForm,
    h('div', { class: 'call-bar' }, muteBtn, doneBtn, typeBtn, hangBtn))
  const page = h('div', { class: 'call' }, live)

  function showType(on) {
    typing = on; typeForm.hidden = !on; typeBtn.setAttribute('aria-pressed', String(on))
    if (on) text.focus()
  }
  function paint() {
    page.dataset.phase = s.phase
    state.textContent = s.muted && s.phase === 'listening' ? 'Muted' : STATE[s.phase] ?? ''
    muteBtn.setAttribute('aria-pressed', String(s.muted))
    doneBtn.disabled = s.phase !== 'listening' || s.muted || !mic
    hint.textContent = s.hint || (s.phase === 'listening' && !mic ? 'Type your answer below.' : '')
    const all = s.answer && !s.done ? [...s.transcript, { role: 'assistant', text: s.answer }] : s.transcript
    lines.replaceChildren(...all.map(l => h('li', { class: l.role, lang: lang() }, h('span', { class: 'sr' }, l.role === 'user' ? 'You: ' : 'Tutor: '), l.text)))
    lines.scrollTop = lines.scrollHeight
  }
  const set = e => { s = callStep(s, e); paint(); if (s.phase === 'ended') finish() }

  // The tutor's answer is read sentence by sentence while it is still being written.
  function feed(all, last) {
    const { done, rest } = takeSentences(all)
    queue.push(...done.slice(queued)); queued = done.length
    if (last && rest) { queue.push(rest); queued++ }
    if (!talking) talk()
  }
  async function talk() {
    talking = true
    while (queue.length && s.phase === 'speaking') await sayNow(queue.shift())
    talking = false
    if (s.phase === 'speaking' && s.done && !queue.length) { set({ type: 'spoke' }); listen() }
  }
  async function tutorTurn() {
    queue.length = 0; queued = 0
    const messages = [{ role: 'user', content: '[start]' }, ...s.transcript.map(l => ({ role: l.role, content: l.text }))]
    const own = asking = new AbortController()
    const r = await ask({ mode: 'role', scenario: role.id, messages }, { signal: own.signal, onText: t => { if (asking !== own) return; set({ type: 'answerText', text: t }); feed(t, false) } })
    if (asking !== own || s.phase === 'ended') return
    asking = null
    if (!r.text) return set({ type: 'error', code: r.code === 'stopped' ? 'busy' : r.code })
    set({ type: 'answerDone', text: r.text }); feed(r.text, true)
  }
  async function listen() {
    if (s.mic !== 'open' || listening) return
    if (!mic) { showType(true); return }
    const own = listening = new AbortController()
    let got
    try {
      got = await listenTurn({ signal: own.signal, ctx: audio, onLevel: v => { level = v } })
    } catch (e) {
      listening = null
      return set({ type: 'error', code: e?.name === 'NotAllowedError' ? 'mic' : e?.name === 'NotFoundError' ? 'no_mic' : 'busy' })
    }
    if (listening === own) listening = null
    level = 0
    if (!got || s.phase !== 'listening') return
    if (got.silent) { set({ type: 'silent' }); return listen() }
    set({ type: 'recorded' })
    const r = await hear({ ...got, lang: lang() })
    if (s.phase !== 'hearing') return
    if (r.code === 'bad_request') { set({ type: 'heard', text: '' }); return listen() }
    if (r.code) return set({ type: 'error', code: r.code })
    set({ type: 'heard', text: r.text })
    if (s.phase === 'thinking') tutorTurn(); else listen()
  }
  function typed() {
    const said = text.value.trim()
    if (!said || !['listening', 'hearing', 'speaking'].includes(s.phase)) return
    text.value = ''
    listening?.abort('drop'); listening = null; stop(); queue.length = 0
    set({ type: 'typed', text: said })
    tutorTurn()
  }
  function hangUp() { tap(); set({ type: 'hangup' }) }

  // The orb follows her voice; when motion is reduced it only changes colour with the state.
  const still = calm()
  function glow() {
    if (!page.isConnected) return
    orb.style.setProperty('--level', still ? '0' : (s.phase === 'listening' ? level : 0).toFixed(3))
    frame = requestAnimationFrame(glow)
  }

  function cleanUp() {
    clearInterval(clock); cancelAnimationFrame(frame)
    listening?.abort('drop'); listening = null; asking?.abort(); asking = null; stop(); queue.length = 0
  }
  leave = () => { if (s.phase !== 'ended') { s = callStep(s, { type: 'hangup' }) } cleanUp() }

  async function finish() {
    cleanUp(); leave = null
    const turns = s.transcript.filter(l => l.role === 'user').length
    if (turns) addPoints(Math.min(turns, 10))
    const box = h('div', { class: 'panel' }, h('p', { class: 'typing', 'aria-label': 'Looking at what you said' }, h('i'), h('i'), h('i')))
    const again = h('div', { class: 'row' }, h('a', { class: 'btn', href: `#/call/${role.id}`, onclick: e => { ready(); if (location.hash === `#/call/${role.id}`) { e.preventDefault(); page.replaceWith(callScreen(role)) } } }, 'Call again'), h('a', { class: 'btn quiet', href: '#/call' }, 'Other scenes'))
    page.replaceChildren(h('div', { class: 'call-end' },
      h('h1', {}, turns ? tr('wellDone') : 'Call ended'),
      s.message && h('p', { class: 'note', role: 'alert' }, s.message),
      turns ? h('p', { class: 'lead' }, `You spoke ${turns} ${turns === 1 ? 'time' : 'times'} in ${time.textContent} minutes. ${Math.min(turns, 10)} ${turns === 1 ? 'point' : 'points'} for today.`) : null,
      turns ? box : null, again))
    page.dataset.phase = 'summary'
    const title = page.querySelector('h1'); title.tabIndex = -1; title.focus({ preventScroll: true })
    if (!turns) return
    if (turns >= 3) celebrate()
    const said = s.transcript.map(l => `${l.role === 'user' ? 'Learner' : 'Partner'}: ${l.text}`).join('\n').slice(-6000)
    const r = await ask({ mode: 'summary', messages: [{ role: 'user', content: said }] })
    if (!r.text) { box.replaceChildren(h('p', {}, 'The summary did not work this time. ', WHY[r.code] ?? '')); return }
    const { fixes, words } = parseSummary(r.text)
    const keep = w => {
      const found = courseWord(w.de)
      if (!found) return null
      const b = button(store.state.cards[found.id] ? 'In your words' : 'Add to my words', () => { if (keepWord(found.id)) toast('Added to your words'); b.textContent = 'In your words'; b.disabled = true }, 'btn quiet small-btn')
      b.disabled = !!store.state.cards[found.id]
      return b
    }
    box.replaceChildren(
      h('h2', {}, 'Better like this'),
      fixes.length ? h('ul', { class: 'fixes' }, fixes.map(f => h('li', {}, h('s', { lang: lang() }, f.wrong), h('strong', { lang: lang() }, f.right), f.why && h('span', { class: 'muted' }, f.why))))
        : h('p', {}, 'No mistakes worth mentioning. ', de(tr('super'))),
      ...(words.length ? [h('h2', {}, 'Words from the call'), h('ul', { class: 'call-words' }, words.map(w => h('li', {}, h('span', {}, de(w.de, 'strong'), h('span', { class: 'muted' }, w.en)), keep(w))))] : []))
  }

  // A tap opened this page, so the voice may speak at once; after a reload a tap on Start is needed first.
  const begin = () => {
    gate.remove()
    started = Date.now()
    clock = setInterval(() => { const sec = Math.floor((Date.now() - started) / 1000); time.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` }, 1000)
    glow()
    if (!voiced) hint.textContent = `This device has no ${langName()} voice, so the answers appear as text.`
    set({ type: 'start' }); tutorTurn()
  }
  const gate = h('div', { class: 'call-gate' }, h('button', { type: 'button', class: 'btn big', onclick: () => { ready(); begin() } }, icon('phone'), 'Start the call'))
  if (Date.now() - tapped < 4000) queueMicrotask(begin); else live.append(gate)
  paint()
  return page
}
