// "Make it yours": every person shapes the app for themselves. Every choice counts at once and saves by itself.
import { h, de, button, icon, sign, miniSign, toast } from '../ui.js'
import { store, myStyle, setStyle } from '../store.js'
import { ACCENTS, FONTS, SIZES, CARDS, FIXED, PLAIN, wear } from '../look.js'
import { getFeel, tap, cue } from '../feel.js'
import { dropBar } from '../motion.js'

const TABS = { design: 'Design', colour: 'Colour', text: 'Text', start: 'Start page', feel: 'Feel' }
let open = 'design' // stays while the app is open, so coming back shows the same tab

const radio = (name, value, now) => h('input', { type: 'radio', name, value, checked: value === now })
const group = (legend, ...inner) => h('fieldset', {}, h('legend', {}, legend), ...inner)
const pick = (name, options, now) => h('div', { class: 'pick' }, options.map(([v, t]) => h('label', {}, radio(name, v, now), t)))

const tabs = {
  design: s => [
    h('fieldset', {}, h('legend', { class: 'sr' }, 'Design'), h('div', { class: 'looks' }, Object.entries(globalThis.LOOKS).map(([id, [name, about, color]]) => h('label', { class: 'look', style: `--picked:${color}` }, radio('theme', id, s.theme),
      h('span', { class: 'look-pic', 'data-theme': id }, h('span', { class: 'sign' }, de('Hallo!', 'span', 'sign-name'))), de(name, 'strong'), h('small', {}, about))))),
    group('Brightness', pick('mode', [['auto', 'Like my device'], ['light', 'Light'], ['dark', 'Dark']], s.mode)),
  ],
  colour: s => {
    const free = s.accent && !Object.values(ACCENTS).some(a => a[1] === s.accent)
    const swatch = (value, name, color) => h('label', { class: 'swatch', style: `--c:${color}` }, radio('accent', value, free ? null : s.accent), h('span', { class: 'dab' }), h('span', {}, name))
    return [
      group('Main colour', h('div', { class: 'swatches' }, swatch('', 'From the design', globalThis.LOOKS[s.theme][2]), Object.values(ACCENTS).map(([name, hex]) => swatch(hex, name, hex)))),
      h('label', { class: 'own-colour' }, h('span', {}, 'Your own colour'), h('input', { type: 'color', name: 'free', value: s.accent || globalThis.LOOKS[s.theme][2] })),
      h('p', { class: 'muted fine' }, 'Text on the colour turns dark or light by itself, so you can always read it. ', de('Der, die'), ' and ', de('das'), ' keep their own colours.'),
    ]
  },
  text: s => [
    group('Headings', h('div', { class: 'fonts' }, [['', 'From the design'], ...Object.entries(FONTS)].map(([id, name]) => h('label', { class: 'font-pick' }, radio('font', id, s.font), h('span', { class: 'font-pic', [id ? 'data-font' : 'data-theme']: id || s.theme }, de('Straße')), h('span', {}, name))))),
    group('Size of all text', pick('size', Object.entries(SIZES), s.size)),
  ],
  start: s => {
    const order = [...s.home, ...Object.keys(CARDS).filter(c => !s.home.includes(c))], said = h('p', { class: 'sr', role: 'status' })
    // Moves a card and keeps the finger, or the keyboard, on the button that was pressed.
    const move = (id, by) => {
      const home = [...myStyle().home], i = home.indexOf(id)
      home.splice(i, 1); home.splice(i + by, 0, id)
      setStyle({ home }); again()
      const li = document.querySelector(`.order [data-card=${id}]`)
      ;(li?.querySelector(`[data-by="${by}"]:not(:disabled)`) ?? li?.querySelector('[data-by]:not(:disabled)'))?.focus({ preventScroll: true })
      document.querySelector('.order-said').textContent = `${CARDS[id]} is now number ${i + by + 1}`
    }
    said.classList.add('order-said')
    return [
      h('p', {}, 'Put the cards of your first page in the order you like. Tasks from your teacher always stay on top.'),
      h('ol', { class: 'order' }, order.map(id => {
        const at = s.home.indexOf(id), on = at >= 0, name = CARDS[id]
        const arrow = (by, ic, word) => h('button', { type: 'button', class: 'icon-btn', 'data-by': String(by), 'aria-label': `Move ${name} ${word}`, disabled: !on || at + by < 0 || at + by >= s.home.length, onclick: () => move(id, by) }, icon(ic))
        return h('li', { 'data-card': id, class: on ? '' : 'off' }, h('span', { class: 'grow' }, name), h('span', { class: 'moves' }, arrow(-1, 'up', 'up'), arrow(1, 'down', 'down')),
          FIXED.includes(id) ? h('span', { class: 'muted small' }, 'Always there') : h('input', { type: 'checkbox', role: 'switch', name: 'show', value: id, checked: on, 'aria-label': `Show ${name}` }))
      })), said]
  },
  feel: s => {
    const feel = getFeel(), toggle = (name, on, title, about) => h('label', { class: 'check' }, h('input', { type: 'checkbox', role: 'switch', name, checked: on }), h('span', {}, title, h('span', { class: 'muted fine' }, about)))
    return [
      toggle('calm', s.calm, 'Less motion', 'Pages, cards and numbers appear without moving. Always on if your device asks for it.'),
      toggle('haptics', feel.haptics, 'Vibration on tap', 'A small tick under your finger, on phones that can do it.'),
      toggle('sounds', feel.sounds, 'Sounds for right and wrong answers', 'They follow the silent switch of your phone.'),
    ]
  },
}

// What a change in the form means for the style.
function patchOf(input) {
  const { name, value, checked } = input
  if (name === 'free') return { accent: value }
  if (name === 'show') { const home = myStyle().home.filter(c => c !== value); return { home: checked ? [...home, value] : home } }
  if (['calm', 'haptics', 'sounds'].includes(name)) return { [name]: checked }
  return { [name]: value }
}

let again = () => {}
export function styleView() {
  const name = store.state.profile.name?.trim() || 'Hallo!'
  const plate = sign(name, 'Erste Schritte', { tag: 'span' })
  const preview = h('div', { class: 'preview', 'aria-hidden': 'true' }, plate, h('div', { class: 'preview-side' }, h('span', { lang: 'de', class: 'word g-die' }, 'die Straße'), h('span', { class: 'btn', lang: 'de' }, 'Weiter')))
  const land = () => { plate.classList.remove('new'); void plate.offsetWidth; plate.classList.add('new') } // the sign takes the change with a small bounce
  const body = h('form', { class: 'panel form', id: 'style-panel', role: 'tabpanel', onsubmit: e => e.preventDefault(),
    oninput: e => { if (e.target.name === 'free') wear({ ...myStyle(), accent: e.target.value }) }, // while the finger is still on the colour field
    onchange: e => {
      const t = e.target
      setStyle(patchOf(t)); land()
      if (t.name === 'haptics') tap()
      if (t.name === 'sounds' && t.checked) cue('right')
      if (['free', 'accent', 'show'].includes(t.name)) again(t.name === 'show' && t.value)
    } })
  const bar = h('div', { class: 'style-tabs', role: 'tablist', 'aria-label': 'What to change' }, Object.entries(TABS).map(([id, title]) => h('button', { type: 'button', role: 'tab', id: `tab-${id}`, 'data-id': id, 'aria-controls': 'style-panel', onclick: () => choose(id) }, title)))
  const glideOn = dropBar(bar)
  // Drawn again from what is saved; the field that was just used keeps the focus.
  again = card => {
    const was = document.activeElement, key = body.contains(was) && was.name ? [was.name, was.value] : null
    for (const b of bar.querySelectorAll('[role=tab]')) { const on = b.dataset.id === open; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1 }
    body.setAttribute('aria-labelledby', `tab-${open}`)
    body.replaceChildren(...tabs[open](myStyle()))
    if (key) [...body.elements].find(x => x.name === key[0] && (card ? x.value === card : x.value === key[1] || key[0] === 'free'))?.focus({ preventScroll: true })
  }
  function choose(id, focus) { open = id; again(); glideOn(); if (focus) bar.querySelector(`[data-id=${id}]`).focus() }
  bar.addEventListener('keydown', e => {
    const ids = Object.keys(TABS), i = ids.indexOf(open), to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: ids.length - 1 }[e.key]
    if (to === undefined) return
    e.preventDefault(); choose(ids[(to + ids.length) % ids.length], true)
  })
  const reset = button('Back to the original', () => {
    const before = { ...myStyle(), ...getFeel() }
    setStyle({ ...PLAIN, haptics: true, sounds: true }); again(); land()
    toast('Everything looks like at the start', { label: 'Undo', run: () => { setStyle(before); again(); land() } })
  }, 'btn quiet')
  again()
  return h('div', { class: 'style-page' }, h('a', { class: 'back', href: '#/account' }, icon('back'), 'Account'), h('h1', {}, 'Make it yours'),
    h('p', {}, store.user ? 'Every change saves by itself and is there on all your devices.' : 'Every change saves by itself. Sign in to have it on all your devices.'),
    preview, bar, body, reset)
}

// The way in, on the account page.
export const styleCard = () => h('a', { class: 'style-card', href: '#/style' }, miniSign('Aa', { mine: true }), h('span', { class: 'grow' }, h('strong', {}, 'Make it yours'), h('span', { class: 'muted small' }, 'Design, colour, text size, start page and feel')), icon('next'))
