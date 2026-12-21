import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyState, mergeState } from '../js/state.js'
import { todayPlan, planReady, sentencesOf } from '../js/plan.js'
import { badges, longestStreak } from '../js/badges.js'
import { gradeExam, flatten } from '../js/exam.js'
import { lessonById, wordsOf } from '../data/index.js'
import exams from '../data/exam-a1.js'

const now = Date.UTC(2026, 11, 21, 12)
const learned = () => {
  const s = emptyState(), l = lessonById('a1-01')
  for (const k of ['words', 'grammar', 'practice']) s.steps[`a1-01/${k}`] = { s: 60, t: now }
  wordsOf(l).forEach((w, i) => { s.cards[w.id] = { box: i % 5, due: i < 3 ? now - 1 : now + 1e9, t: now, ok: 1, no: i } })
  return s
}
test('a new learner has no plan yet, and it does not break', () => {
  assert.equal(planReady(emptyState()), false)
  assert.deepEqual(todayPlan(emptyState()), { words: [], repair: [], listen: [], say: [] })
})
test('the plan takes due words, fills up with shaky ones and repeats mistakes first', () => {
  const s = learned(), wrong = lessonById('a1-01').ex[2]
  s.tests.x = { t: now - 1000, wrong: [{ q: wrong[1] }] }
  const p = todayPlan(s, Math.random, now)
  assert.equal(p.words.length, 6)
  for (const w of wordsOf(lessonById('a1-01')).slice(0, 3)) assert.ok(p.words.includes(w.id))
  assert.deepEqual(p.repair[0], wrong); assert.equal(p.repair.length, 5)
  assert.ok(!p.listen.some(x => p.say.includes(x)))
})
test('every A1 and A2 lesson has at least two sentences to say', () => {
  for (const id of ['a1-01', 'a1-12', 'a1-13', 'a1-24', 'a2-01', 'a2-06']) assert.ok(sentencesOf(lessonById(id)).length >= 2, id)
})
test('marks from two devices are merged, the newer one wins', () => {
  const a = emptyState(), b = emptyState()
  a.marks.x = { n: 1, t: 1 }; b.marks.x = { n: 2, t: 2 }; b.marks.y = { n: 1, t: 1 }
  assert.deepEqual(mergeState(a, b).marks, { x: { n: 2, t: 2 }, y: { n: 1, t: 1 } })
})
test('streaks and badges count what was done', () => {
  const s = learned()
  for (const d of ['2026-02-27', '2026-02-28', '2026-03-01', '2026-03-05']) s.days[d] = { x: 3 }
  assert.equal(longestStreak(s), 3)
  const b = Object.fromEntries(badges(s).map(x => [x.id, x]))
  assert.ok(b.start.done && b.streak3.done && !b.streak7.done && !b.exam.done)
  assert.equal(b.words50.n, 16)
})
for (const [i, exam] of exams.entries()) test(`practice exam ${i + 1} has the parts and points of the real one`, () => {
  const l = flatten(exam, 'listening'), r = flatten(exam, 'reading')
  assert.deepEqual([exam.listening.map(p => p.items.length), l.length, r.length, exam.writing.form.fields.length], [[6, 4, 5], 15, 15, 5])
  assert.equal(exam.speaking.reduce((n, p) => n + p.max, 0), 15)
  for (const [, q] of [...l, ...r]) assert.ok(q.prompt && q.why && q.answer !== undefined)
  const all = Object.fromEntries([...l, ...r].map(([k, q]) => [k, String(q.answer)]))
  const best = gradeExam(exam, i + 1, { answers: all, form: exam.writing.form.fields.map(f => f[1].at(-1)), text: 'Hallo', picks: { w0: 3, w1: 3, w2: 3, w3: 1, s0: 3, s1: 6, s2: 6 } })
  assert.deepEqual([best.points, best.score, best.passed, best.wrong.length], [60, 100, true, 0])
  const none = gradeExam(exam, i + 1, { picks: { w0: 3, s0: 99 } })
  assert.deepEqual([none.points, none.passed, none.wrong.length], [3, false, 35])
})
