// What there is to earn. Every badge says how far the learner is: n of max.
import { allLevels, STEPS, wordById } from '../data/index.js'
import { pointsOn, dayKey } from './state.js'

export function longestStreak(state) {
  let best = 0, run = 0, last = null
  for (const key of Object.keys(state.days).filter(d => /^\d{4}-\d\d-\d\d$/.test(d) && pointsOn(state, d)).sort()) {
    const [y, m, d] = key.split('-').map(Number)
    run = last && dayKey(new Date(y, m - 1, d - 1, 12)) === last ? run + 1 : 1
    best = Math.max(best, run); last = key
  }
  return best
}
const lessonsDone = s => allLevels.flatMap(l => l.lessons).filter(l => STEPS.every(([k]) => s.steps[`${l.id}/${k}`])).length
const marks = (s, start) => Object.entries(s.marks ?? {}).filter(([k]) => k.startsWith(start)).map(([, v]) => v)
const words = s => Object.keys(s.cards).filter(wordById)
const tests = (s, is) => Object.values(s.tests).filter(is).length

const LIST = [
  ['start', 'Los geht’s', 'Finish the first step of a lesson', 1, s => Object.keys(s.steps).length],
  ['streak3', 'Drei am Stück', 'Learn on three days in a row', 3, longestStreak],
  ['streak7', 'Eine ganze Woche', 'Learn on seven days in a row', 7, longestStreak],
  ['streak30', 'Ein ganzer Monat', 'Learn on 30 days in a row', 30, longestStreak],
  ['words50', 'Wortsammler', 'Collect 50 words', 50, s => words(s).length],
  ['words250', 'Wortschatz', 'Collect 250 words', 250, s => words(s).length],
  ['words600', 'Wandelndes Wörterbuch', 'Collect 600 words', 600, s => words(s).length],
  ['firm50', 'Sitzt!', 'Know 50 words well', 50, s => words(s).filter(id => s.cards[id].box >= 4).length],
  ['lesson1', 'Erste Lektion', 'Finish a whole lesson', 1, lessonsDone],
  ['lesson10', 'Zehn Lektionen', 'Finish ten lessons', 10, lessonsDone],
  ['plan7', 'Zehn Minuten täglich', 'Do the daily plan seven times', 7, s => marks(s, 'plan:').length],
  ['say25', 'Mutig gesprochen', 'Say 25 sentences aloud', 25, s => marks(s, 'said:').reduce((n, m) => n + (m.n ?? 0), 0)],
  ['pass1', 'Bestanden', 'Pass a test', 1, s => tests(s, t => t.passed)],
  ['full', 'Volle Punktzahl', 'Get 100 % in a test', 1, s => tests(s, t => t.score === 100)],
  ['exam', 'Prüfungsreif', 'Pass a complete practice exam', 1, s => tests(s, t => t.kind === 'exam' && t.passed)],
  ['levela1', 'A1 geschafft', 'Pass the A1 level test', 60, s => s.steps['a1/test']?.s ?? 0],
  ['levela2', 'A2 geschafft', 'Pass the A2 level test', 60, s => s.steps['a2/test']?.s ?? 0],
  ['levelmka1', 'Македонски A1', 'Pass the Macedonian A1 level test', 60, s => s.steps['mk-a1/test']?.s ?? 0],
]
export const badges = state => LIST.map(([id, name, text, max, count]) => { const n = Math.min(max, count(state)); return { id, name, text, n, max, done: n >= max } })
