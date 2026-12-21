import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyState } from '../js/state.js'
import { STEPS, levels } from '../data/index.js'
import { lessonTopic, currentLesson } from '../js/topic.js'

const st = (level, steps = {}) => { const s = emptyState(); s.profile.level = level; s.steps = steps; return s }
const allDone = level => Object.fromEntries(level.lessons.flatMap(l => STEPS.map(([s]) => [`${l.id}/${s}`, 100])))

test('the current lesson is the first unfinished one of her level', () => {
  const a1 = levels[0]
  assert.equal(currentLesson(st('a1'), levels).lesson.id, a1.lessons[0].id)
  const first = Object.fromEntries(STEPS.map(([s]) => [`${a1.lessons[0].id}/${s}`, 90]))
  assert.equal(currentLesson(st('a1', first), levels).lesson.id, a1.lessons[1].id)
  assert.equal(currentLesson(st('a1', first), levels).level.id, 'a1')
})
test('with her level done it moves on to the next level with work left', () => {
  const r = currentLesson(st('a1', allDone(levels[0])), levels)
  assert.equal(r.level.id, levels[1].id); assert.equal(r.lesson.id, levels[1].lessons[0].id)
})
test('no lesson left gives null', () => {
  const steps = Object.assign({}, ...levels.map(allDone))
  assert.equal(currentLesson(st('a1', steps), levels), null)
})
test('the topic names the lesson, its grammar and words, and stays short', () => {
  const level = levels[0], lesson = level.lessons[0]
  const t = lessonTopic(lesson, level, 'Words')
  assert.ok(t.includes(lesson.title) && t.includes(lesson.grammar.t) && t.includes('step: Words'))
  assert.ok(t.includes(lesson.words[0].split(' | ')[0]))
  assert.ok(t.length <= 1500)
  assert.ok(!lessonTopic(lesson, level).includes('step:'))
})
