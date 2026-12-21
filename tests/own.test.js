import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyState } from '../js/state.js'
import { useLists, listWords, wordById } from '../data/index.js'
import { taskState, progressOf, taskHref, taskTitle, byHand, parseQuestions, questionsText, ownQuestion } from '../js/tasks.js'
import { toQuestion, isRight } from '../js/quiz.js'

const made = '2026-12-21T10:00:00Z', since = Date.parse(made)
const task = patch => ({ id: 't1', kind: 'voice', title: 'x', note: '', created_at: made, ...patch })

test('a recording is judged by a person, like a text', () => {
  assert.ok(byHand(task())); assert.ok(!byHand(task({ kind: 'own' })))
  assert.equal(taskState(task(), emptyState()), 'open')
  assert.equal(taskState(task({ handed_at: made }), emptyState()), 'waiting')
  assert.equal(taskState(task({ handed_at: made, rating: 'again' }), emptyState()), 'again')
  assert.equal(taskState(task({ handed_at: made, rating: 'good' }), emptyState()), 'done')
})
test('an own lesson counts when it was finished after the task was given', () => {
  const t = task({ kind: 'own', own_id: 'abc' }), at = (time, n = 75) => ({ ...emptyState(), marks: { 'own:abc': { n, t: time } } })
  assert.equal(progressOf(t, emptyState()).done, false)
  assert.equal(progressOf(t, at(since - 1)).done, false)
  assert.deepEqual(progressOf(t, at(since + 1)), { n: 1, max: 1, done: true, score: 75 })
  assert.equal(taskHref(t, emptyState()), '#/own/abc')
  assert.equal(taskTitle('own', null, { title: 'Unser Sommer' }), 'Lesson: Unser Sommer')
})
test('questions are read line by line, and bad lines are named', () => {
  const { questions, bad } = parseQuestions('Wo waren wir? | am Meer | zu Hause\n\n Es hat geregnet. | Falsch \nOhne Antwort\nDoppelt? | ja | ja\nNur eine? | vielleicht')
  assert.deepEqual(questions, [{ q: 'Wo waren wir?', a: ['am Meer', 'zu Hause'] }, { q: 'Es hat geregnet.', a: ['falsch'] }])
  assert.deepEqual(bad, ['Ohne Antwort', 'Doppelt? | ja | ja', 'Nur eine? | vielleicht'])
  assert.deepEqual(parseQuestions(questionsText(questions)).questions, questions)
  const [mc, tf] = questions.map(q => toQuestion(ownQuestion(q)))
  assert.ok(isRight(mc, 'am Meer')); assert.ok(!isRight(mc, 'zu Hause')); assert.ok(isRight(tf, false)); assert.ok(!isRight(tf, true))
})
test('words of own lessons join the trainer and keep their recording', () => {
  const lesson = { id: 'l1', words: [{ de: 'der Strand, ¨-e', en: 'beach', example: 'Der Strand war leer.', audio: 'lessons/a.m4a' }, { de: 'schwimmen', en: 'to swim' }] }
  useLists([lesson])
  const [a, b] = listWords(lesson)
  assert.equal(a.audio, 'lessons/a.m4a'); assert.equal(a.article, 'der'); assert.equal(b.audio, undefined)
  assert.equal(wordById(a.id)?.en, 'beach')
  useLists([])
})
