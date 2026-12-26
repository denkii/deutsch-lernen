import { langOf, withThe, toLatin } from './script.js'
// Small DOM helpers. Text always goes in as text, never as HTML.
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v)
    else if (k in el && !['list', 'type', 'role'].includes(k) && typeof v !== 'string') el[k] = v
    else el.setAttribute(k === 'className' ? 'class' : k, v === true ? '' : v)
  }
  el.append(...children.flat(3).filter(c => c !== undefined && c !== null && c !== false))
  return el
}
// Text in the language that is learned; Cyrillic letters mean Macedonian.
export const de = (text, tag = 'span', cls) => h(tag, { lang: langOf(text), class: cls }, text)
// How a Macedonian text sounds, in Latin letters. Nothing for German.
export const latin = (text, tag = 'p') => (langOf(text) === 'mk' ? h(tag, { class: 'latin muted' }, toLatin(text)) : null)
export const button = (label, onclick, cls = 'btn') => h('button', { type: 'button', class: cls, onclick }, label)

const PATHS = {
  sound: 'M4 9v6h4l5 4V5L8 9H4zm12-1a5 5 0 0 1 0 8M18.5 5.5a9 9 0 0 1 0 13',
  learn: 'M4 20h16M7 20V9M17 20V9M3 4h18v6H3z', words: 'M4 5h13v14H4zM8 5V3h12v13h-3M8 10h5M8 14h5',
  tests: 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h3', progress: 'M4 20V12M10 20V5M16 20v-9M21 20H3',
  next: 'M9 5l7 7-7 7', up: 'M12 19V6M6 11l6-6 6 6', down: 'M12 5v13M6 13l6 6 6-6',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0', back: 'M15 5l-7 7 7 7', chat: 'M4 5h16v11H10l-5 4v-4H4zM8 9h8M8 12h5', send: 'M12 19V5M6 11l6-6 6 6', stop: 'M7 7h10v10H7z', pen: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5', spark: 'M12 3l2 6 6 3-6 2-2 7-2-7-6-2 6-3z', mic: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7', star: 'M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2 6.4 20.3l1.2-6.3L3 9.6l6.3-.8z', ok: 'M5 13l4 4L19 7', flame: 'M12 3c1.2 3.2 5.5 5.6 5.5 10.6a5.5 5.5 0 0 1-11 0c0-2.2 1-3.8 2.2-4.9 0 2.1 1 3.3 2.2 3.3 0-3.2-1.1-5.8 1.1-9z', play: 'M8 5.5v13l10.5-6.5z', muted: 'M9 9v2a3 3 0 0 0 5.1 2.1M15 10V6a3 3 0 0 0-5.8-1.1M5 11a7 7 0 0 0 11.6 5.3M19 11a7 7 0 0 1-.7 3M12 18v3M4 4l16 16', phone: 'M5 4h3.5l2 5-2.4 1.5a11 11 0 0 0 5.4 5.4L15 13.5l5 2V19a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z', no: 'M6 6l12 12M18 6L6 18',
}
export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path')
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'icon' })) svg.setAttribute(k, v)
  p.setAttribute('d', PATHS[name]); svg.append(p)
  return svg
}

// Nouns carry their gender colour; plural-only nouns stay neutral.
const GENDER = { еден: ['der', 'm', 'masculine'], една: ['die', 'f', 'feminine'], едно: ['das', 'n', 'neuter'], едни: ['pl', 'pl', 'plural only'] }
export const genderClass = article => `g-${GENDER[article]?.[0] ?? article}`
export function word(w) {
  if (w.lang === 'mk' && w.article) return h('span', { class: `word ${genderClass(w.article)}` }, h('span', { lang: 'mk' }, w.word), ' ', h('abbr', { class: 'gender', title: GENDER[w.article][2] }, GENDER[w.article][1]))
  if (!w.article) return de(w.de, 'span', 'word')
  return h('span', { lang: 'de', class: `word g-${w.pluralOnly ? 'pl' : w.article}` }, h('span', { class: 'art' }, w.article), ' ', w.word)
}
// "-n" and "¨-er" become the whole word: Namen, Länder
export function fullPlural({ word: w, plural: p }) {
  const m = p.match(/^(¨?)-(\p{L}*)$/u)
  if (!m) return p
  const stem = m[1] ? w.replace(/(au|[aouAOU])(?!.*[aouAOU])/, v => ({ au: 'äu', a: 'ä', o: 'ö', u: 'ü', A: 'Ä', O: 'Ö', U: 'Ü' })[v]) : w
  return stem + m[2]
}
export const pluralText = w => (w.lang === 'mk' ? mkForms(w) : w.pluralOnly ? 'plural only' : w.plural ? `plural: ${fullPlural(w)}` : w.article ? 'no plural' : '')

const mkForms = w => (!w.article || w.pluralOnly ? '' : [`the: ${withThe(w)}`, w.plural && `plural: ${w.plural}`].filter(Boolean).join(', '))

export const bar = (value, max, label) => h('div', { class: 'bar', role: 'progressbar', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': String(max), 'aria-valuenow': String(Math.min(value, max)) },
  h('span', { style: `width:${max ? Math.min(100, (value / max) * 100) : 0}%` }))

// A ring that fills to the share of a goal, with the number in the middle.
const C = 2 * Math.PI * 46
export function ringParts(value, max) {
  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((value / max) * 100))) : 0
  return { pct, dash: `${((C * pct) / 100).toFixed(1)} ${C.toFixed(1)}` }
}
const svg = (tag, attrs) => { const el = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); return el }
export function ring(value, max, label, under = `of ${max}`) {
  const { dash } = ringParts(value, max), pic = svg('svg', { viewBox: '0 0 112 112', 'aria-hidden': 'true' })
  pic.append(svg('circle', { class: 'track', cx: 56, cy: 56, r: 46 }), svg('circle', { class: 'fill', cx: 56, cy: 56, r: 46, 'stroke-dasharray': dash, transform: 'rotate(-90 56 56)' }))
  return h('div', { class: value > 0 ? 'ring' : 'ring empty', role: 'progressbar', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': String(max), 'aria-valuenow': String(Math.min(value, max)) },
    pic, h('span', { class: 'ring-in', 'aria-hidden': 'true' }, h('strong', { class: 'ring-n' }, String(value)), h('span', {}, under)))
}

export function sign(name, under, { href, cls = '', done = false, tag = 'h2', label } = {}) {
  return h(href ? 'a' : 'div', { class: `sign ${cls} ${done ? 'done' : ''}`, href, 'aria-label': label },
    h(tag, { class: 'sign-name', lang: langOf(name) }, name), under && [' ', h('span', { class: 'sign-under' }, under)])
}

// A small town sign in front of a line of a list; crossed out like the real one once you have left the place behind you.
export const miniSign = (name, { done = false, mine = false } = {}) => h('span', { class: `sign mini ${done || mine ? '' : 'side'} ${done ? 'done' : ''}`, 'aria-hidden': 'true' }, h('span', { class: 'sign-name' }, name))

let toastTimer
// act: { label, run } adds a button, for example to undo what just happened.
export function toast(text, act) {
  const box = document.getElementById('toast'), hide = () => box.classList.remove('on', 'act')
  box.replaceChildren(text, act ? button(act.label, () => { hide(); act.run() }, 'link') : '')
  box.classList.add('on'); box.classList.toggle('act', !!act)
  clearTimeout(toastTimer); toastTimer = setTimeout(hide, act ? 8000 : 4000)
}
export const date = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
