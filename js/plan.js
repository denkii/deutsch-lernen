// Ten minutes for today, made from what is due, what went wrong and what was learned. No page, no server.
import { lessonById, myWord, course, courseOf } from '../data/index.js'
import { due } from './srs.js'
import { shuffle } from './quiz.js'

const MONTH = 30 * 86400000
const practised = state => Object.keys(state.steps).filter(k => /^(mk-)?\w\d-\d+\/(practice|grammar|words)$/.test(k) && courseOf(k) === course).map(k => k.split('/')[0]).filter((id, i, all) => all.indexOf(id) === i).map(lessonById).filter(Boolean)

// Exercises to repeat: wrong ones from tests first, then from the lessons whose practice went worst.
export function toRepair(state, n = 5, rnd = Math.random, now = Date.now()) {
  const lessons = practised(state), all = lessons.flatMap(l => l.ex)
  const wrong = new Set(Object.values(state.tests).filter(t => t.t > now - MONTH).flatMap(t => (Array.isArray(t.wrong) ? t.wrong : []).map(w => w.q)))
  const first = shuffle(all.filter(q => wrong.has(q[1])), rnd)
  const score = l => state.steps[`${l.id}/practice`]?.s ?? 50
  const rest = [...lessons].sort((a, b) => score(a) - score(b)).slice(0, 3).flatMap(l => l.ex).filter(q => !first.includes(q))
  return [...first, ...shuffle(rest, rnd)].slice(0, n)
}

export const sentencesOf = lesson => [lesson.dict, ...lesson.grammar.eg.map(([d]) => d)].filter(s => s.split(' ').length >= 3 && !/[()/–]/.test(s))

export function todayPlan(state, rnd = Math.random, now = Date.now()) {
  const lessons = practised(state), known = Object.keys(state.cards).filter(myWord)
  const waiting = due(state.cards, now).filter(myWord)
  // Not enough due? Then the shakiest words.
  const shaky = known.filter(id => !waiting.includes(id)).sort((a, b) => state.cards[a].box - state.cards[b].box || state.cards[b].no - state.cards[a].no)
  const hardest = [...waiting].sort((a, b) => state.cards[b].no - state.cards[a].no).slice(0, 12)
  const words = shuffle([...hardest, ...shaky.slice(0, Math.max(0, 6 - hardest.length))], rnd)
  const lines = shuffle(lessons.flatMap(sentencesOf), rnd)
  return { words, repair: toRepair(state, 5, rnd, now), listen: lines.slice(0, 2), say: lines.slice(2, 5) }
}
export const planReady = state => practised(state).length > 0
