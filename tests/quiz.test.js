import test from 'node:test'
import assert from 'node:assert/strict'
import { levels } from '../data/index.js'
import { toQuestion, isRight, wordQuestions, lessonTest, levelTest, grade, suggestLevel, PASS } from '../js/quiz.js'

test('options are shuffled but the right answer survives', () => {
  const q = toQuestion(['mc', 'x', ['right', 'b', 'c'], 'why'], () => 0)
  assert.equal(q.answer, 'right'); assert.deepEqual([...q.options].sort(), ['b', 'c', 'right'])
})
test('a sentence puzzle never starts solved', () => {
  for (const r of [0, 0.5, 0.999]) {
    const q = toQuestion(['order', 'x', 'Ich komme aus Rom.', 'w'], () => r)
    assert.notEqual(q.tokens.join(' '), 'Ich komme aus Rom')
  }
})
test('isRight for every type', () => {
  assert.ok(isRight(toQuestion(['tf', 'x', false, 'w']), 'false'))
  assert.ok(isRight(toQuestion(['gap', 'x ___', ['fängt'], 'w']), 'faengt'))
  assert.ok(isRight(toQuestion(['order', 'x', 'Ich komme aus Rom.', 'w']), 'Ich komme aus Rom'))
  assert.ok(!isRight(toQuestion(['mc', 'x', ['a', 'b', 'c'], 'w']), undefined))
})
test('word questions never offer two right options', () => {
  for (const level of levels) for (const lesson of level.lessons)
    for (const q of wordQuestions(lesson, level)) if (q.options) {
      assert.equal(q.options.filter(o => o === q.answer).length, 1, q.prompt)
      assert.equal(new Set(q.options).size, q.options.length, q.prompt)
    }
})
test('every lesson and level gives a full test', () => {
  for (const level of levels) {
    const t = levelTest(level)
    assert.deepEqual(t.sections.map(s => s.questions.length), [5, 5, 8, 8], level.id)
    for (const lesson of level.lessons) assert.equal(lessonTest(lesson, level).sections.reduce((n, s) => n + s.questions.length, 0), 12, lesson.id)
  }
})
test('all right gives 100, nothing answered gives 0 and lists every mistake', () => {
  const t = levelTest(levels[0]), all = t.sections.flatMap(s => s.questions)
  const full = grade(t, all.map(q => q.type === 'tf' ? String(q.answer) : q.accepted?.[0] ?? q.answer))
  assert.equal(full.score, 100); assert.equal(full.wrong.length, 0); assert.ok(full.passed)
  const none = grade(t, [])
  assert.equal(none.score, 0); assert.equal(none.wrong.length, 26); assert.ok(!none.passed)
})
test('59 % shown as 59 does not pass, 60 does', () => {
  const make = right => grade({ sections: [{ name: 's', questions: Array.from({ length: 100 }, () => toQuestion(['mc', 'q', ['a', 'b', 'c'], 'w'])) }] }, Array.from({ length: 100 }, (_, i) => i < right ? 'a' : 'b'))
  assert.equal(PASS, 60); assert.ok(!make(59).passed); assert.ok(make(60).passed)
})
test('placement suggests the first level that is not yet solid', () => {
  assert.equal(suggestLevel({ a1: 1 }), 'a1')
  assert.equal(suggestLevel({ a1: 3, a2: 2, b1: 1 }), 'b1')
  assert.equal(suggestLevel({ a1: 3, a2: 3, b1: 3, b2: 3, c1: 3, c2: 3 }), 'c2')
})
