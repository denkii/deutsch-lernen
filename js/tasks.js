// What a task is, how far the learner is with it, and how it is called. No server, no page.
import { STEPS, levelById, lessonById, listWords, parseWord } from '../data/index.js'
import { dayKey, pointsOn } from './state.js'

export const RATINGS = { great: 'Sehr gut!', good: 'Gut gemacht!', again: 'Please try again' }

export const stepsDone = (steps, lessonId) => STEPS.filter(([s]) => steps[`${lessonId}/${s}`]).length
export const nextStep = (steps, lessonId) => STEPS.find(([s]) => !steps[`${lessonId}/${s}`])?.[0] ?? 'words'

// How far an exercise is: n of max, and the score once it is done. Texts are judged by a person.
export function progressOf(task, state, lists = []) {
  const since = Date.parse(task.created_at) || 0
  const touched = id => (state.cards[id]?.t ?? 0) >= since
  let n = 0, max = 1, score = null
  if (task.kind === 'lesson') {
    max = STEPS.length; n = stepsDone(state.steps, task.ref)
    if (n === max) score = Math.round(STEPS.reduce((sum, [s]) => sum + (state.steps[`${task.ref}/${s}`].s ?? 0), 0) / max)
  } else if (task.kind === 'test') {
    const taken = Object.values(state.tests).filter(r => r.ref === task.ref && r.t >= since)
    if (taken.length) { n = 1; score = Math.max(...taken.map(r => r.score)) }
  } else if (task.kind === 'words') {
    max = Number(task.ref) || 20; n = Math.min(max, Object.keys(state.cards).filter(touched).length)
  } else if (task.kind === 'list') {
    const list = lists.find(l => l.id === task.list_id), words = list ? listWords(list) : []
    max = words.length || 1; n = words.filter(w => touched(w.id)).length
  }
  return { n, max, done: n >= max, score }
}

// open, waiting (handed in, not looked at yet), again (sent back) or done
export function taskState(task, state, lists) {
  if (task.kind !== 'text') return task.done_at || (state && progressOf(task, state, lists).done) ? 'done' : 'open'
  if (task.rating) return task.rating === 'again' ? 'again' : 'done'
  return task.handed_at ? 'waiting' : 'open'
}

const dayOf = key => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d, 12) }
const short = key => dayOf(key).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
export function dueText(due, today = new Date()) {
  if (!due) return ''
  const now = dayKey(today), next = dayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1, 12))
  return due === now ? 'Due today' : due === next ? 'Due tomorrow' : due < now ? `Was due on ${short(due)}` : `Due on ${short(due)}`
}
export const isLate = (task, state, today = new Date(), lists) => !!task.due && ['open', 'again'].includes(taskState(task, state, lists)) && task.due < dayKey(today)
export const doneLate = task => !!(task.due && task.done_at) && dayKey(new Date(task.done_at)) > task.due

export function taskHref(task, state) {
  if (task.kind === 'lesson') return `#/lesson/${task.ref}/${nextStep(state.steps, task.ref)}`
  if (task.kind === 'test') return `#/test/${task.ref.includes('-') ? 'lesson' : 'level'}/${task.ref}`
  if (task.kind === 'words') return '#/words'
  if (task.kind === 'list') return `#/list/${task.list_id}`
  return `#/task/${task.id}`
}

export function taskTitle(kind, ref, list) {
  if (kind === 'words') return `Practise ${ref} words`
  if (kind === 'list') return `Learn the words: ${list.title}`
  const lesson = lessonById(ref), level = levelById(ref.slice(0, 2))
  if (kind === 'test') return lesson ? `Test ${level.name}: ${lesson.title}` : `Level test ${level.name}`
  return `Lesson ${level.name}: ${lesson.title}`
}

// One word per line: German | English | example. "=", a tab or a dash between spaces work as well.
export function parseList(text) {
  const words = [], bad = [], seen = new Set()
  for (const line of text.split('\n').map(l => l.trim()).filter(Boolean)) {
    const cut = [/\s*\|\s*/, /\s*\t\s*/, /\s*=\s*/, /\s+[–—-]\s+/].find(r => r.test(line))
    const [de, en, example = ''] = cut ? line.split(cut).map(s => s.trim()) : []
    if (!de || !en) { bad.push(line); continue }
    const key = parseWord(`${de} | ${en}`).de
    if (seen.has(key)) continue
    seen.add(key); words.push(example ? { de, en, example } : { de, en })
  }
  return { words, bad }
}
export const listText = words => words.map(w => [w.de, w.en, w.example].filter(Boolean).join(' | ')).join('\n')

export function lastDays(state, n, today = new Date()) {
  return Array.from({ length: n }, (_, i) => {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - n + 1 + i, 12)
    return { day, points: pointsOn(state, dayKey(day)) }
  })
}
export const weekPoints = (state, today = new Date()) => lastDays(state, ((today.getDay() + 6) % 7) + 1, today).reduce((n, d) => n + d.points, 0)
