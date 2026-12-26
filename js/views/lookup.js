// The sheet that opens when she taps a word, and the word search.
import { h, de, button, icon, toast, word, pluralText, latin } from '../ui.js'
import { lang, langName } from '../lang.js'
import { store, keepWord } from '../store.js'
import { wordById } from '../../data/index.js'
import { findWord, searchWords } from '../lookup.js'
import { speakIcon } from './learn.js'
import { openTutor } from './tutor.js'

let sheet = null
const mine = w => Object.keys(store.state.cards).some(id => id === w.id || wordById(id)?.de === w.de)

export function openWord(found, asked = String(found)) {
  const w = typeof found === 'string' ? findWord(found) : found
  sheet ??= document.body.appendChild(h('dialog', { class: 'word-sheet', 'aria-labelledby': 'word-sheet-title', onclick: e => { if (e.target === sheet) sheet.close() } }))
  const close = h('button', { type: 'button', class: 'icon-btn sheet-close', 'aria-label': 'Close', onclick: () => sheet.close() }, icon('no'))
  if (!w) {
    sheet.replaceChildren(close, h('h2', { id: 'word-sheet-title', lang: lang() }, asked),
      h('p', {}, 'This word is not in the course words yet. The tutor can explain it.'),
      h('div', { class: 'row' }, button('Ask the tutor', () => { sheet.close(); openTutor({ as: 'ask', text: `What does „${asked}“ mean? Give one short example sentence.`, sendNow: true }) })))
  } else {
    const keep = button(mine(w) ? 'In my words' : 'Add to my words', () => { keepWord(w.id); toast('Added to your words'); keep.textContent = 'In my words'; keep.disabled = true }, 'btn quiet')
    keep.disabled = mine(w)
    sheet.replaceChildren(close,
      h('h2', { id: 'word-sheet-title', class: 'sheet-word' }, word(w)),
      latin(w.de), h('p', { class: 'sheet-en' }, w.en),
      pluralText(w) && h('p', { class: 'muted' }, pluralText(w)),
      w.example && de(w.example, 'p', 'example'),
      h('div', { class: 'row' }, speakIcon(w.de, w), keep))
  }
  if (!sheet.open) sheet.showModal()
  sheet.querySelector('.sheet-close').focus()
}

export function searchView() {
  const field = h('input', { type: 'search', 'aria-label': `Search words in ${langName()} or English`, placeholder: `${langName()} or English`, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'search' })
  const count = h('p', { class: 'muted small', role: 'status' })
  const out = h('ul', { class: 'results' })
  const run = () => {
    const q = field.value, found = searchWords(q)
    out.replaceChildren(...found.map(w => h('li', {}, h('button', { type: 'button', class: 'result', onclick: () => openWord(w) },
      h('span', {}, word(w), h('span', { class: 'muted' }, ` ${pluralText(w)}`)), h('span', { class: 'muted' }, w.en)))))
    count.textContent = !q.trim() ? lang() === 'mk' ? 'Type a few letters. Latin letters work as well: voda finds вода.' : 'Type a few letters. ae, oe, ue and ss work for ä, ö, ü and ß.' : found.length ? `${found.length}${found.length === 40 ? '+' : ''} ${found.length === 1 ? 'word' : 'words'}` : 'No words found. Try the English word or fewer letters.'
  }
  field.addEventListener('input', run); run()
  queueMicrotask(() => field.focus({ preventScroll: true }))
  return h('div', { class: 'search-page' }, h('a', { class: 'back', href: '#/words' }, icon('back'), 'Words'), h('h1', {}, 'Search words'),
    h('form', { class: 'search-box', role: 'search', onsubmit: e => { e.preventDefault(); field.blur() } }, icon('search'), field), count, out)
}
