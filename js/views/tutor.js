// The tutor panel: a sheet from below on phones, a column on the right on wide screens.
import { h, de, button, icon } from '../ui.js'
import { store, onChange } from '../store.js'
import { ask, blocks, spoken, loadChats, saveChats, WHY, ROLES, roleName } from '../tutor.js'
import { t as tr, lang, langName, talkAbout } from '../lang.js'
import { speak, stop, hasLiveVoice as hasVoice } from '../speech.js'
import { levels, course } from '../../data/index.js'
import { currentLesson } from '../topic.js'

// The page's own subject, else the lesson she is on: the tutor answers about that.
const mine = () => { const c = currentLesson(store.state, levels); return c && { name: c.lesson.title, level: c.level.id, mine: true } }
const here = () => context ?? mine()

const MODES = {
  ask: { name: 'Ask', hint: 'Ask about a word, a rule, or anything you did not understand.', field: 'Your question' },
  talk: { name: 'Talk', get hint() { return `Talk in ${langName()}. The tutor answers at your level and corrects one mistake at a time.` }, get field() { return tr('write') } },
  role: { name: 'Role play', get hint() { return `Choose a scene. The tutor plays the other person, and you answer in ${langName()}.` }, get field() { return tr('write') } },
  check: { name: 'Check my text', get hint() { return `Paste a ${langName()} text. You get it back corrected, with the reasons.` }, get field() { return `Your ${langName()} text` } },
}
const SCENES = { mk: [['Во пекара', 'Да играме: во пекара. Ти работиш таму и почнуваш.'], ['Во ресторан', 'Да играме: во ресторан. Ти си келнер и почнуваш.'], ['Прашувам за патот', 'Да играме: ја барам станицата и те прашувам за патот. Ти почнуваш.'], ['На лекар', 'Да играме: на лекар. Ти си лекар и почнуваш.'], ['Мојот ден', 'Прашај ме како ми беше денот.']], de: [['Beim Bäcker', 'Wir spielen: Beim Bäcker. Du arbeitest dort und fängst an.'], ['Im Restaurant', 'Wir spielen: Im Restaurant. Du bist die Bedienung und fängst an.'], ['Nach dem Weg fragen', 'Wir spielen: Ich suche den Bahnhof und frage dich nach dem Weg. Du fängst an.'], ['Beim Arzt', 'Wir spielen: Beim Arzt. Du bist die Ärztin und fängst an.'], ['Mein Tag', 'Frag mich, wie mein Tag war.']] }
const QUESTIONS = { de: ['When do I use der, die and das?', 'What is the difference between "du" and "Sie"?', 'How do I say the time in German?'], mk: ['How do I know if a word is masculine, feminine or neuter?', 'When do I use го, ја and ги?', 'How do I say the time in Macedonian?'] }

let context = null, mode = 'ask', chats = {}, owner = null, running = null, panel, opener
const log = h('div', { class: 'chat', role: 'log', 'aria-live': 'polite', 'aria-label': 'Conversation' })
const wide = matchMedia('(min-width: 62rem)'), fine = matchMedia('(pointer: fine)')

const field = h('textarea', { rows: '1', maxlength: '4000', enterkeyhint: 'send', oninput: grow, onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && mode !== 'check') { e.preventDefault(); send() } } })
const go = h('button', { class: 'btn send', type: 'submit', 'aria-label': 'Send' }, icon('send'))
const tabs = h('div', { class: 'modes', role: 'group', 'aria-label': 'What the tutor does' }, Object.entries(MODES).map(([id, m]) => h('button', { type: 'button', 'data-mode': id, onclick: () => pick(id) }, m.name)))

function grow() { field.style.height = 'auto'; field.style.height = `${Math.min(field.scrollHeight + 4, 180)}px` }
const messages = () => (chats[mode] ??= [])

function body(text) {
  return blocks(text).map(b => {
    const line = parts => parts.map(p => (p.b ? h('strong', {}, p.t) : p.t))
    if (b.type === 'ul') return h('ul', {}, b.lines.map(l => h('li', {}, line(l))))
    if (b.type === 'fix') return h('p', { class: 'fix' }, h('span', { class: 'sr' }, 'Correction: '), icon('pen'), h('span', {}, line(b.lines[0])))
    return h('p', {}, b.lines.flatMap((l, i) => [i > 0 && h('br'), ...line(l)]))
  })
}
const german = () => mode === 'talk' || mode === 'role'
const sceneOf = list => ROLES.find(r => r.id === list.find(m => m.scene)?.scene)
const bubble = m => m.content === '[start]' ? h('p', { class: 'muted fine scene-line' }, 'Role play: ', de(sceneOf([m]) ? roleName(sceneOf([m])) : '', 'strong'))
  : h('div', { class: `msg ${m.role}`, lang: german() ? lang() : undefined }, m.role === 'user' ? h('p', { class: 'own' }, m.content) : body(m.content),
  m.role === 'assistant' && german() && hasVoice() && h('button', { type: 'button', class: 'icon-btn small', 'aria-label': 'Listen', onclick: () => speak(spoken(m.content)) }, icon('sound')))
const toEnd = () => { log.scrollTop = log.scrollHeight }

function starters() {
  const chip = (label, text) => h('button', { type: 'button', class: 'chip', lang: german() ? lang() : undefined, onclick: () => send(text) }, label)
  if (mode === 'check') return null
  if (mode === 'role') return h('div', { class: 'chips' }, ROLES.map(r => h('button', { type: 'button', class: 'chip', lang: lang(), onclick: () => { chats.role = []; send('[start]', { scene: r.id }) } }, roleName(r))))
  if (mode === 'talk') { const about = here(); return h('div', { class: 'chips' }, about && chip(course === 'mk' ? `Да зборуваме за „${about.name}“` : `Über „${about.name}“ sprechen`, talkAbout(about.name)), SCENES[course].map(([l, t]) => chip(l, t))) }
  return h('div', { class: 'chips' }, (context ? ['Explain this in simple words.', 'Give me three more examples.', 'Make a small exercise for me.'] : QUESTIONS[course]).map(q => chip(q, q)))
}

function draw() {
  for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.dataset.mode === mode))
  const m = MODES[mode], list = messages()
  field.placeholder = m.field; field.setAttribute('aria-label', m.field); field.lang = mode === 'ask' ? 'en' : lang()
  const about = here()
  panel.querySelector('.about').replaceChildren(...(about ? [about.mine ? 'Your lesson: ' : 'About: ', de(about.name, 'strong')] : ['']))
  panel.querySelector('form').hidden = !store.user
  panel.querySelector('.clear').hidden = !list.length
  if (!store.user) { log.replaceChildren(h('div', { class: 'hello' }, h('p', {}, `Sign in and the tutor explains words and rules, talks with you in ${langName()} and checks your texts.`), h('a', { class: 'btn', href: '#/account', onclick: close }, 'Sign in'))); return }
  log.replaceChildren(...(list.length ? list.map(bubble) : [h('div', { class: 'hello' }, h('p', {}, m.hint), starters(), h('p', { class: 'muted fine' }, 'The tutor is an AI and can be wrong. Your messages go to the AI service Groq in the USA, without your name or email. Do not write anything private. The chat is kept on this device only.'))]))
  busy(!!running); toEnd()
}
function busy(on) { go.replaceChildren(icon(on ? 'stop' : 'send')); go.setAttribute('aria-label', on ? 'Stop' : 'Send') }

function pick(id) { if (running) running.abort(); mode = id; draw(); if (fine.matches) field.focus() }

async function send(text = field.value, extra = {}) {
  text = text.trim()
  if (running || !text || !store.user) return
  field.value = ''; grow()
  if (mode === 'role' && !sceneOf(messages()) && !extra.scene) extra = { scene: 'smalltalk' } // typed straight away: a chat
  const list = messages(), user = owner, own = running = new AbortController()
  list.push({ role: 'user', content: text, ...extra }); saveChats(user, chats)
  draw()
  const wait = h('div', { class: 'msg assistant' }, h('p', { class: 'typing', 'aria-label': 'The tutor is writing' }, h('i'), h('i'), h('i')))
  log.append(wait); toEnd()
  let due = 0
  const result = await ask({ mode, messages: list, level: context?.level, topic: context?.topic, scenario: mode === 'role' ? sceneOf(list)?.id : undefined }, { signal: own.signal, onText: t => {
    cancelAnimationFrame(due)
    due = requestAnimationFrame(() => { const low = log.scrollHeight - log.scrollTop - log.clientHeight < 80; wait.replaceChildren(...body(t)); if (low) toEnd() })
  } })
  cancelAnimationFrame(due)
  if (running === own) running = null
  if (result.text) list.push({ role: 'assistant', content: result.text })
  else list.pop() // the question goes back into the field, so nothing has to be typed twice
  if (user !== owner) return
  saveChats(user, chats)
  if (chats[mode] !== list) return
  draw()
  if (!result.text) {
    if (!field.value && text !== '[start]') { field.value = text; grow() }
    if (result.code !== 'stopped') { log.append(h('p', { class: 'note', role: 'alert' }, WHY[result.code] ?? WHY.busy)); toEnd() }
  }
}

function build() {
  panel = h('dialog', { id: 'tutor', 'aria-labelledby': 'tutor-title' },
    h('header', {}, h('div', {}, h('h2', { id: 'tutor-title' }, 'Tutor'), h('p', { class: 'about muted' })),
      h('a', { class: 'btn quiet call-link', href: '#/call', onclick: () => close() }, icon('phone'), 'Call'),
      button('Clear chat', () => { if (running) running.abort(); chats[mode] = []; saveChats(owner, chats); draw() }, 'clear link'),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close the tutor', onclick: () => close() }, icon('no'))),
    tabs, log, h('form', { onsubmit: e => { e.preventDefault(); if (running) running.abort(); else send() } }, field, go))
  panel.addEventListener('cancel', e => { e.preventDefault(); close() })
  panel.addEventListener('click', e => { if (e.target === panel && panel.matches(':modal')) close() })
  panel.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); close() } })
  document.body.append(panel)
  // iPhones lay the keyboard over the page, so the sheet has to move up by itself.
  const view = globalThis.visualViewport
  view?.addEventListener('resize', () => { panel.style.setProperty('--keys', `${Math.max(0, innerHeight - view.height - view.offsetTop)}px`); toEnd() })
}

const fab = h('button', { type: 'button', id: 'ask-tutor', 'aria-haspopup': 'dialog', onclick: () => openTutor() }, icon('chat'), h('span', {}, 'Tutor'))
document.body.append(fab)

function close() {
  if (!panel?.open) return
  stop()
  const end = () => { panel.classList.remove('leaving'); panel.close(); document.body.classList.remove('with-tutor'); fab.hidden = hidden; (opener?.isConnected ? opener : fab).focus?.({ preventScroll: true }) }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return end()
  panel.classList.add('leaving'); setTimeout(end, 160)
}

// text + send asks at once; text alone is put into the field.
export function openTutor({ as, text, sendNow = false } = {}) {
  if (!panel) build()
  if (as && as !== mode) { if (running) running.abort(); mode = as }
  if (!panel.open) {
    opener = document.activeElement
    if (wide.matches) { panel.show(); document.body.classList.add('with-tutor') } else panel.showModal()
    fab.hidden = true
  }
  draw()
  if (text && sendNow && !running) return send(text)
  if (text) { field.value = text; grow() }
  if (fine.matches && store.user) field.focus()
}

let hidden = false
// Every page says what it is about before it is drawn. During a test there is no tutor, and the admin area has its own buttons.
export function tutorPage(path) {
  rightChats()
  context = null
  hidden = /^\/(test|admin|call)\b/.test(path)
  document.body.classList.toggle('no-tutor', hidden)
  if (hidden && panel?.open) { panel.close(); document.body.classList.remove('with-tutor') }
  fab.hidden = hidden || !!panel?.open
}
export function tutorAbout(about) { context = about }
export function tutorDrawn() { if (panel?.open) { if (!running) draw(); if (panel.matches(':modal')) close() } }

// Each course has its own chats.
function rightChats() {
  const id = store.user ? store.user.id + (course === 'mk' ? ':mk' : '') : null
  if (id === owner) return
  if (running) running.abort()
  owner = id; chats = id ? loadChats(id) : {}
  if (panel?.open) draw()
}
onChange(rightChats)
