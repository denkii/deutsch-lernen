import a1 from './a1.js'
import a1Part2 from './a1-part2.js'
import a1Part3 from './a1-part3.js'
import a2 from './a2.js'
import a2Part2 from './a2-part2.js'
import a2Part3 from './a2-part3.js'
import a2Part4 from './a2-part4.js'
import b1 from './b1.js'
import b2 from './b2.js'
import c1 from './c1.js'
import c2 from './c2.js'
import mkA1 from './mk-a1.js'
import { langOf } from '../js/script.js'

const more = (level, ...parts) => ({ ...level, lessons: [...level.lessons, ...parts.flat()] })
const inCourse = (id, list) => list.map(l => ({ ...l, course: id }))
const LEVELS = { de: inCourse('de', [more(a1, a1Part2, a1Part3), more(a2, a2Part2, a2Part3, a2Part4), b1, b2, c1, c2]), mk: inCourse('mk', [mkA1]) }
// Two courses, one app. "course" and "levels" are what is being learned right now; ids of the Macedonian course start with "mk-",
// so the progress of both lives side by side in the same document.
export let course = 'de', levels = LEVELS.de
export const allLevels = [...LEVELS.de, ...LEVELS.mk]
export const levelById = id => allLevels.find(l => l.id === id)
export const lessonById = id => allLevels.flatMap(l => l.lessons).find(l => l.id === id)
export const courseOf = id => (String(id).startsWith('mk-') ? 'mk' : 'de')
export const levelIdOf = id => String(id).match(/^(?:mk-)?[a-c][12]/)?.[0]
export function useCourse(id) {
  id = LEVELS[id] ? id : 'de'
  if (id === course) return false
  course = id; levels = LEVELS[id]; listsVersion++
  return true
}
// The learner's level in the course that is open
export const myLevel = (profile, list = levels) => list.find(l => l.id === (list[0].course === 'mk' ? profile?.levelMk : profile?.level)) ?? list[0]

// The seven stops of a lesson
export const STEPS = [['words', 'Words'], ['grammar', 'Grammar'], ['practice', 'Practice'], ['reading', 'Reading'], ['listening', 'Listening'], ['writing', 'Writing'], ['speaking', 'Speaking']]

// "der Tisch, -e | table | Der Tisch ist groß." → an object the views can use
export function parseWord(line, lessonId = '') {
  const [head, en, example] = line.split(' | ').map(s => s.trim())
  if (langOf(head) === 'mk') return parseMk(head, en, example, lessonId)
  const noun = head.match(/^(der|die|das) (.+?)(?:, (.+)| \((Pl\.)\))?$/)
  if (!noun) return { id: `${lessonId}:${head}`, de: head, en, example }
  const [, article, word, plural, plOnly] = noun
  return { id: `${lessonId}:${article} ${word}`, de: `${article} ${word}`, article, word, plural: plOnly ? '' : (plural || ''), pluralOnly: !!plOnly, en, example }
}

// "книга (f), книги | book | Читам книга." The gender shows in еден, една, едно, as it does in der, die, das. "de" is the word itself.
const ONE = { m: 'еден', f: 'една', n: 'едно', pl: 'едни' }
function parseMk(head, en, example, lessonId) {
  const noun = head.match(/^(.+?) \((m|f|n|pl)\)(?:, (.+))?$/)
  if (!noun) return { id: `${lessonId}:${head}`, lang: 'mk', de: head, en, example }
  const [, word, gender, plural] = noun
  return { id: `${lessonId}:${word}`, lang: 'mk', de: word, article: ONE[gender], word, plural: plural || '', pluralOnly: gender === 'pl', en, example }
}

export const wordsOf = lesson => lesson.words.map(w => parseWord(w, lesson.id))

const byId = new Map()
export function wordById(id) {
  if (!byId.size) for (const l of allLevels) for (const le of l.lessons) for (const w of wordsOf(le)) byId.set(w.id, w)
  return byId.get(id) ?? own.get(id)
}
// The same, but only for words of the open course
export const inThisCourse = w => (w.lang ?? 'de') === course
export function myWord(id) { const w = wordById(id); return w && inThisCourse(w) ? w : undefined }

// Word lists an admin made. Their words get ids of their own, so they never mix with course words.
let own = new Map()
export const listWords = list => list.words.map(w => ({ ...parseWord([w.de, w.en, w.example].filter(Boolean).join(' | '), `l-${list.id}`), ...(w.audio && { audio: w.audio }) }))
export function useLists(lists) { own = new Map(lists.flatMap(listWords).map(w => [w.id, w])); listsVersion++ }
export let listsVersion = 0
// Every word of the open course and of the admin's lists in that language.
export function allWords() { wordById(''); return [...byId.values(), ...own.values()].filter(inThisCourse) }

// Three questions per level, easiest first. The first option is the right one.
export const placement = [
  ['a1', 'mc', 'Ich ___ aus Italien.', ['komme', 'kommst', 'kommen']],
  ['a1', 'mc', 'Ich möchte ___ Kaffee, bitte.', ['einen', 'ein', 'eine']],
  ['a1', 'mc', 'Gestern ___ ich ins Kino gegangen.', ['bin', 'habe', 'war']],
  ['a2', 'mc', 'Er bleibt zu Hause, weil er krank ___.', ['ist', 'sein', 'war gewesen']],
  ['a2', 'mc', 'Die Lampe steht auf ___ Tisch.', ['dem', 'den', 'das']],
  ['a2', 'mc', 'Dieser Zug ist ___ als der andere.', ['schneller', 'am schnellsten', 'schnell']],
  ['b1', 'mc', 'Das ist der Mann, ___ ich geholfen habe.', ['dem', 'den', 'der']],
  ['b1', 'mc', 'Wenn ich Zeit ___, würde ich mitkommen.', ['hätte', 'habe', 'hatte']],
  ['b1', 'mc', '___ es regnete, gingen wir spazieren.', ['Obwohl', 'Trotzdem', 'Deshalb']],
  ['b2', 'mc', 'Je länger ich warte, ___ nervöser werde ich.', ['desto', 'als', 'so']],
  ['b2', 'mc', 'Das Problem ___ sich leicht lösen.', ['lässt', 'kann', 'wird']],
  ['b2', 'mc', 'Die Sprecherin erklärte, die Lage ___ ernst.', ['sei', 'seien', 'wäre gewesen']],
  ['c1', 'mc', 'Er ___ nichts gesehen haben, sagt er. (Man zweifelt daran.)', ['will', 'soll', 'darf']],
  ['c1', 'mc', 'die Fragen, die zu klären sind = die ___ Fragen', ['zu klärenden', 'geklärten', 'klärenden']],
  ['c1', 'mc', 'Sie sagte ab, ___ sie ohnehin wenig Zeit hatte.', ['zumal', 'dennoch', 'folglich']],
  ['c2', 'mc', 'Das ___ keiner weiteren Erklärung.', ['bedarf', 'braucht', 'benötigt']],
  ['c2', 'mc', '___ Beweisen wurde das Verfahren eingestellt.', ['Mangels', 'Zwecks', 'Seitens']],
  ['c2', 'mc', '„Lassen wir die Kirche im Dorf“ heißt:', ['Übertreiben wir nicht.', 'Bleiben wir zu Hause.', 'Seien wir still.']],
]
