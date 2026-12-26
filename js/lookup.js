// Finding a word she taps or types: course words and the words of her teacher's lists.
import { allWords, listsVersion, course } from '../data/index.js'
import { fullPlural } from './ui.js'
import { foldMk, isMk, withThe, pluralWithThe } from './script.js'

const ENDINGS = ['st', 'en', 'er', 'es', 'em', 'e', 'n', 's', 't']
// Macedonian verbs are listed as "he works" (работи), adjectives as "one good man" (добар).
const ENDINGS_MK = ['аат', 'еат', 'ујат', 'аме', 'ате', 'име', 'ите', 'еме', 'ете', 'иот', 'ата', 'ото', 'ам', 'аш', 'иш', 'еш', 'ат', 'от', 'та', 'то', 'те', 'м', 'ш', 'а', 'о', 'е', 'и']
const clean = s => String(s ?? '').replace(/[^\p{L}\s-]/gu, '').trim()
const fold = s => (course === 'mk' ? foldMk(s.toLowerCase()) : foldDe(s))
const foldDe = s => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')

let index = null, words = null, built = -1
function ready() {
  if (built === listsVersion && index) return
  built = listsVersion; index = new Map(); words = []
  const seen = new Set()
  // Nouns win: "Essen" is the food before it is the verb.
  const put = (key, w) => { key = key.toLowerCase(); const had = index.get(key); if (!had || (!had.article && w.article)) index.set(key, w) }
  for (const w of allWords()) {
    put(w.word ?? w.de, w)
    if (w.article && w.plural && !w.pluralOnly) put(fullPlural(w), w)
    if (w.lang === 'mk' && w.article) { if (w.pluralOnly) put(pluralWithThe(w.word), w); else { put(withThe(w), w); if (w.plural) put(pluralWithThe(w.plural), w) } }
    if (!seen.has(w.de)) { seen.add(w.de); words.push(w) }
  }
}

export function findWord(token) {
  const t = clean(token).toLowerCase()
  if (!t) return null
  ready()
  if (index.has(t)) return index.get(t)
  if (isMk(t)) return findMk(t)
  for (const e of ENDINGS) {
    if (!t.endsWith(e) || t.length - e.length < 3) continue
    const stem = t.slice(0, -e.length)
    for (const guess of [stem, `${stem}en`, `${stem}n`, `${stem}e`]) if (index.has(guess)) return index.get(guess)
  }
  return null
}

function findMk(t) {
  for (const e of ENDINGS_MK) {
    if (!t.endsWith(e) || t.length - e.length < 2) continue
    const stem = t.slice(0, -e.length)
    for (const guess of [`${stem}а`, `${stem}и`, `${stem}е`, stem, `${stem.slice(0, -1)}а${stem.slice(-1)}`, `${stem}о`]) if (index.has(guess)) return index.get(guess)
  }
  return null
}

// Never during a test or an exam, and never where a tap already does something.
export function lookupAllowed(path, el) {
  if (/^\/(test|exam|placement)\b/.test(path)) return false
  return !el?.closest?.('button, input, textarea, select, a, label, .choice, .token, .letter, .call-live, [data-no-lookup]')
}

// The word under a finger or the mouse, only in German or Macedonian text.
export function wordAt(x, y, doc = document) {
  let node, offset
  if (doc.caretPositionFromPoint) { const p = doc.caretPositionFromPoint(x, y); node = p?.offsetNode; offset = p?.offset }
  else if (doc.caretRangeFromPoint) { const r = doc.caretRangeFromPoint(x, y); node = r?.startContainer; offset = r?.startOffset }
  if (!node || node.nodeType !== 3 || !node.parentElement?.closest('[lang=de], [lang=mk]')) return null
  const text = node.data, letter = /[\p{L}-]/u
  let a = offset, b = offset
  while (a > 0 && letter.test(text[a - 1])) a--
  while (b < text.length && letter.test(text[b])) b++
  return b > a ? text.slice(a, b).replace(/^-+|-+$/g, '') || null : null
}

// German or English; "ae", "oe", "ue" and "ss" find ä, ö, ü and ß. Words that start with it come first.
export function searchWords(q, limit = 40) {
  const f = fold(clean(q))
  if (!f) return []
  ready()
  const rank = w => {
    const base = fold(w.word ?? w.de), en = fold(w.en ?? '')
    if (base === f) return 0
    if (base.startsWith(f)) return 1
    if (en === f || en.startsWith(`${f} `) || en.startsWith(`to ${f}`) || en === `to ${f}`) return 2
    if (fold(w.de).includes(f)) return 3
    if (en.includes(f)) return 4
    return 9
  }
  return words.map(w => [rank(w), w]).filter(([r]) => r < 9)
    .sort((a, b) => a[0] - b[0] || (a[1].word ?? a[1].de).length - (b[1].word ?? b[1].de).length)
    .slice(0, limit).map(([, w]) => w)
}
