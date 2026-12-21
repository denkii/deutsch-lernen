import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyState } from '../js/state.js'
import { STEPS, levels, wordById, useLists, listWords } from '../data/index.js'
import { taskState, progressOf, dueText, isLate, doneLate, taskHref, parseList, listText, weekPoints, lastDays, taskTitle, weekDots } from '../js/tasks.js'
import { diffWords } from '../js/check.js'

const today = new Date(2026, 11, 23, 9) // a Wednesday
const made = '2026-12-21T10:00:00Z', since = Date.parse(made)
const st = patch => ({ ...emptyState(), ...patch })
const task = patch => ({ id: 't1', kind: 'text', title: 'x', note: '', created_at: made, ...patch })

test('a written task goes from open to handed in, back, and done', () => {
  assert.equal(taskState(task(), st()), 'open')
  assert.equal(taskState(task({ handed_at: made }), st()), 'waiting')
  assert.equal(taskState(task({ handed_at: made, rating: 'again' }), st()), 'again')
  assert.equal(taskState(task({ handed_at: made, rating: 'good' }), st()), 'done')
})
test('a lesson is done when all seven steps are', () => {
  const t = task({ kind: 'lesson', ref: 'a1-01' })
  const steps = Object.fromEntries(STEPS.map(([s]) => [`a1-01/${s}`, { s: 80, t: 1 }]))
  assert.deepEqual(progressOf(t, st({ steps })), { n: 7, max: 7, done: true, score: 80 })
  delete steps['a1-01/speaking']
  assert.equal(taskState(t, st({ steps })), 'open')
  assert.equal(progressOf(t, st({ steps })).n, 6)
  assert.equal(taskHref(t, st({ steps })), '#/lesson/a1-01/speaking')
})
test('only a test taken after the task was given counts, and the best one is kept', () => {
  const t = task({ kind: 'test', ref: 'a1' })
  const before = { a: { t: since - 1, ref: 'a1', score: 90 }, c: { t: since + 1, ref: 'a1-01', score: 90 } }
  assert.equal(progressOf(t, st({ tests: before })).done, false)
  const p = progressOf(t, st({ tests: { ...before, b: { t: since + 5, ref: 'a1', score: 40 }, d: { t: since + 6, ref: 'a1', score: 70 } } }))
  assert.equal(p.done, true); assert.equal(p.score, 70)
  assert.equal(taskHref(t, st()), '#/test/level/a1'); assert.equal(taskHref(task({ kind: 'test', ref: 'a1-02' }), st()), '#/test/lesson/a1-02')
})
test('words count once each, from the moment the task was given', () => {
  const cards = { a: { t: since + 1 }, b: { t: since + 2 }, c: { t: since - 5 } }
  assert.deepEqual(progressOf(task({ kind: 'words', ref: '2' }), st({ cards })), { n: 2, max: 2, done: true, score: null })
  assert.equal(progressOf(task({ kind: 'words', ref: '20' }), st({ cards })).done, false)
})
test('an own word list works in the word trainer', () => {
  const list = { id: '9a6b2c00-0000-4000-8000-000000000001', title: 'Tiere', words: [{ de: 'der Hund, -e', en: 'dog', example: 'Der Hund ist groß.' }, { de: 'laufen', en: 'to run' }] }
  useLists([list])
  const [dog, run] = listWords(list)
  assert.equal(wordById(dog.id).de, 'der Hund'); assert.equal(dog.plural, '-e'); assert.equal(run.de, 'laufen')
  const t = task({ kind: 'list', list_id: list.id })
  assert.equal(progressOf(t, st({ cards: { [dog.id]: { t: since + 1 } } }), [list]).n, 1)
  assert.equal(progressOf(t, st({ cards: { [dog.id]: { t: since + 1 }, [run.id]: { t: since + 1 } } }), [list]).done, true)
  assert.equal(progressOf(t, st(), []).done, false)
  useLists([]); assert.equal(wordById(dog.id), undefined)
})
test('due dates read naturally', () => {
  assert.equal(dueText('2026-12-23', today), 'Due today'); assert.equal(dueText('2026-12-24', today), 'Due tomorrow')
  assert.equal(dueText('2026-12-30', today), 'Due on 30 Dec'); assert.equal(dueText('2026-12-20', today), 'Was due on 20 Dec'); assert.equal(dueText(null, today), '')
  assert.equal(isLate(task({ due: '2026-12-22' }), st(), today), true); assert.equal(isLate(task({ due: '2026-12-23' }), st(), today), false)
  assert.equal(isLate(task({ due: '2026-12-22', handed_at: made }), st(), today), false)
  assert.equal(doneLate(task({ due: '2026-12-22', done_at: '2026-12-23T12:00:00Z' })), true); assert.equal(doneLate(task({ due: '2026-12-23', done_at: '2026-12-23T12:00:00Z' })), false)
})
test('typed word lists are read line by line, and bad lines are named', () => {
  const r = parseList('der Hund, -e = dog = Der Hund ist groß.\n\nlaufen | to run\nder Hund, -e | dog again\nKatze\ndie E-Mail, -s – email\nschlafen\tto sleep')
  assert.deepEqual(r.words.map(w => w.de), ['der Hund, -e', 'laufen', 'die E-Mail, -s', 'schlafen'])
  assert.equal(r.words[0].example, 'Der Hund ist groß.'); assert.equal(r.words[2].en, 'email')
  assert.deepEqual(r.bad, ['Katze'])
  assert.deepEqual(parseList(listText(r.words)).words, r.words)
})
test('the week starts on Monday', () => {
  const s = st({ days: { '2026-12-20': { a: 50 }, '2026-12-21': { a: 5 }, '2026-12-23': { a: 2, b: 3 } } })
  assert.equal(weekPoints(s, today), 10); assert.equal(weekPoints(s, new Date(2026, 11, 20, 9)), 50)
  const d = lastDays(s, 14, today); assert.equal(d.length, 14); assert.equal(d.at(-1).points, 5); assert.equal(d.at(-4).points, 50)
})
test('every exercise gets a title that fits', () => {
  for (const l of levels) for (const x of l.lessons) for (const kind of ['lesson', 'test']) { const t = taskTitle(kind, x.id); assert.ok(t.includes(x.title) && t.length <= 160) }
  assert.equal(taskTitle('test', 'a1'), 'Level test A1'); assert.equal(taskTitle('words', '20'), 'Practise 20 words')
})
test('a correction marks capital letters and punctuation too', () => {
  assert.deepEqual(diffWords('ich habe ein hund', 'Ich habe einen Hund.', true).map(w => w.ok), [false, true, false, false])
  assert.deepEqual(diffWords('ich habe', 'Ich habe.').map(w => w.ok), [true, true])
})
test('the week as seven dots from Monday', () => {
  const s = st({ days: { '2026-12-20': { a: 50 }, '2026-12-21': { a: 5 }, '2026-12-23': { a: 2, b: 3 } } })
  const w = weekDots(s, today)
  assert.deepEqual(w.map(d => d.label), ['M', 'T', 'W', 'T', 'F', 'S', 'S'])
  assert.deepEqual(w.map(d => d.done), [true, false, true, false, false, false, false])
  assert.deepEqual(w.map(d => d.today), [false, false, true, false, false, false, false])
  assert.deepEqual(w.map(d => d.future), [false, false, false, true, true, true, true])
  assert.equal(w[0].name, 'Monday')
})
