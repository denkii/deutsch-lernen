// Turning course content into questions and tests, and grading them.
import { wordsOf } from '../data/index.js'
import { same } from './check.js'

export const PASS = 60

export function shuffle(list, rnd = Math.random) {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}
const pick = (list, n, rnd) => shuffle(list, rnd).slice(0, n)

export function toQuestion([type, prompt, answer, why = ''], rnd = Math.random) {
  if (type === 'mc') return { type, prompt, options: shuffle(answer, rnd), answer: answer[0], why }
  if (type === 'tf') return { type, prompt, answer, why }
  if (type === 'order') {
    const words = answer.replace(/[.!?]+$/, '').split(' ')
    let tokens = shuffle(words, rnd)
    if (tokens.join(' ') === words.join(' ')) tokens = [...words.slice(1), words[0]]
    return { type, prompt, tokens, answer, accepted: [answer], why }
  }
  return { type, prompt, answer: answer[0], accepted: answer, why }
}

export function isRight(q, given) {
  if (given === undefined || given === null || given === '') return false
  if (q.type === 'mc') return given === q.answer
  if (q.type === 'tf') return String(given) === String(q.answer)
  return same(given, q.accepted)
}

const articleQ = w => ({ type: 'mc', prompt: `___ ${w.word}`, options: ['der', 'die', 'das'], answer: w.article, why: `${w.de} = ${w.en}`, wordId: w.id, say: w.de })

function meaningQ(w, pool, toGerman, rnd) {
  const key = toGerman ? 'de' : 'en'
  const others = pick([...new Set(pool.filter(x => x.en !== w.en && x.de !== w.de).map(x => x[key]))].filter(x => x !== w[key]), 3, rnd)
  return { type: 'mc', prompt: toGerman ? w.en : w.de, ask: toGerman ? 'How do you say this in German?' : 'What does this mean?', germanPrompt: !toGerman, options: shuffle([w[key], ...others], rnd), answer: w[key], why: w.example, wordId: w.id, say: w.de }
}

export const typeQ = w => ({ type: 'type', prompt: w.en, ask: w.article ? 'Write it in German, with der, die or das.' : 'Write it in German.', answer: w.de, accepted: [w.de], why: w.example, wordId: w.id, say: w.de })

const poolOf = level => level.lessons.flatMap(wordsOf)
const single = w => w.article && !w.pluralOnly

// Each word once: meaning, translation or article, in turn.
export function wordQuestions(lesson, level, rnd = Math.random, words = wordsOf(lesson)) {
  const pool = poolOf(level)
  return shuffle(words, rnd).map((w, i) => (i % 3 === 2 && single(w) ? articleQ(w) : meaningQ(w, pool, i % 3 === 1, rnd)))
}

// Long word lists are learned in groups of about 13.
export function wordGroups(words, size = 13) {
  const n = words.length <= size * 1.5 ? 1 : Math.ceil(words.length / size)
  return Array.from({ length: n }, (_, i) => words.slice(Math.round((i * words.length) / n), Math.round(((i + 1) * words.length) / n)))
}

export function reviewQuestion(w, level, box, rnd = Math.random) {
  if (box >= 3) return typeQ(w)
  if (box === 2 && single(w)) return articleQ(w)
  return meaningQ(w, poolOf(level), box >= 1, rnd)
}

export function lessonTest(lesson, level, rnd = Math.random) {
  return {
    kind: 'lesson', ref: lesson.id, title: `${level.name}: ${lesson.title}`,
    sections: [
      { name: 'Vocabulary', questions: wordQuestions(lesson, level, rnd).slice(0, 5) },
      { name: 'Grammar', questions: pick(lesson.ex, 5, rnd).map(q => toQuestion(q, rnd)) },
      { name: 'Listening', audio: lesson.listen.x, questions: lesson.listen.q.slice(0, 2).map(q => toQuestion(q, rnd)) },
    ],
  }
}

export function levelTest(level, rnd = Math.random) {
  const words = pick(poolOf(level), 8, rnd)
  return {
    kind: 'level', ref: level.id, title: `Level test ${level.name}`, write: level.exam.write,
    sections: [
      { name: 'Reading', title: level.exam.read.t, text: level.exam.read.x, questions: level.exam.read.q.map(q => toQuestion(q, rnd)) },
      { name: 'Listening', audio: level.exam.listen.x, questions: level.exam.listen.q.map(q => toQuestion(q, rnd)) },
      { name: 'Vocabulary', questions: wordQuestions(null, level, rnd, words) },
      { name: 'Grammar', questions: pick(level.lessons.flatMap(l => l.ex), 8, rnd).map(q => toQuestion(q, rnd)) },
    ],
  }
}

export const showAnswer = (q, a) => (a === undefined || a === null || a === '' ? '(no answer)' : q.type === 'tf' ? (String(a) === 'true' ? 'richtig' : 'falsch') : String(a))

// answers: one entry per question, in the order of the sections
export function grade(test, answers) {
  let i = 0
  const wrong = []
  const sections = test.sections.map(s => {
    let points = 0
    for (const q of s.questions) {
      const given = answers[i++]
      if (isRight(q, given)) points++
      else wrong.push({ section: s.name, q: q.prompt, given: showAnswer(q, given), right: showAnswer(q, q.answer), why: q.why })
    }
    return { name: s.name, points, max: s.questions.length }
  })
  const points = sections.reduce((n, s) => n + s.points, 0), max = sections.reduce((n, s) => n + s.max, 0)
  const score = Math.floor((points / max) * 100)
  return { points, max, score, passed: score >= PASS, sections, wrong }
}

const ORDER = ['a1', 'a2', 'b1', 'b2', 'c1', 'c2']
export const suggestLevel = right => ORDER.find(l => (right[l] ?? 0) < 2) ?? 'c2'
