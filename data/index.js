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

const more = (level, ...parts) => ({ ...level, lessons: [...level.lessons, ...parts.flat()] })
export const levels = [more(a1, a1Part2, a1Part3), more(a2, a2Part2, a2Part3, a2Part4), b1, b2, c1, c2]
export const levelById = id => levels.find(l => l.id === id)
export const lessonById = id => levels.flatMap(l => l.lessons).find(l => l.id === id)

// The seven stops of a lesson
export const STEPS = [['words', 'Words'], ['grammar', 'Grammar'], ['practice', 'Practice'], ['reading', 'Reading'], ['listening', 'Listening'], ['writing', 'Writing'], ['speaking', 'Speaking']]

// "der Tisch, -e | table | Der Tisch ist groß." → an object the views can use
export function parseWord(line, lessonId = '') {
  const [head, en, example] = line.split(' | ').map(s => s.trim())
  const noun = head.match(/^(der|die|das) (.+?)(?:, (.+)| \((Pl\.)\))?$/)
  if (!noun) return { id: `${lessonId}:${head}`, de: head, en, example }
  const [, article, word, plural, plOnly] = noun
  return { id: `${lessonId}:${article} ${word}`, de: `${article} ${word}`, article, word, plural: plOnly ? '' : (plural || ''), pluralOnly: !!plOnly, en, example }
}

export const wordsOf = lesson => lesson.words.map(w => parseWord(w, lesson.id))

const byId = new Map()
export function wordById(id) {
  if (!byId.size) for (const l of levels) for (const le of l.lessons) for (const w of wordsOf(le)) byId.set(w.id, w)
  return byId.get(id) ?? own.get(id)
}

// Word lists an admin made. Their words get ids of their own, so they never mix with course words.
let own = new Map()
export const listWords = list => list.words.map(w => ({ ...parseWord([w.de, w.en, w.example].filter(Boolean).join(' | '), `l-${list.id}`), ...(w.audio && { audio: w.audio }) }))
export function useLists(lists) { own = new Map(lists.flatMap(listWords).map(w => [w.id, w])); listsVersion++ }
export let listsVersion = 0
// Every course word and every word of the admin's lists.
export function allWords() { wordById(''); return [...byId.values(), ...own.values()] }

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
