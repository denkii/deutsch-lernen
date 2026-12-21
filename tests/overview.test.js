import test from 'node:test'
import assert from 'node:assert/strict'
import { learner } from '../js/overview.js'

const today = new Date(2026, 11, 21, 9)
const row = {
  email: 'anna@example.com', name: 'Anna', level: 'a2', words: 14, saved_at: '2026-12-21T08:00:00Z',
  steps: { 'a1-01/words': { s: 100, t: 1 } },
  days: { '2026-12-20': { phone: 5 }, '2026-12-21': { phone: 2, laptop: 3 } },
  tests: { x: { t: 10, title: 'Erste', score: 40, passed: false }, y: { t: 20, title: 'Zweite', score: 80, passed: true } },
}
test('one learner is summed up from the saved progress', () => {
  const l = learner(row, today)
  assert.equal(l.name, 'Anna'); assert.equal(l.level, 'A2'); assert.equal(l.words, 14)
  assert.equal(l.points, 10); assert.equal(l.today, 5); assert.equal(l.streak, 2); assert.equal(l.passed, 1)
  assert.deepEqual(l.tests.map(t => t.title), ['Zweite', 'Erste'])
  assert.equal(l.saved, Date.parse(row.saved_at))
})
test('an account that was never used still shows, under its email', () => {
  const l = learner({ email: 'new@example.com', name: null, level: null, words: 0, saved_at: null, steps: {}, days: {}, tests: {} }, today)
  assert.equal(l.name, 'new@example.com'); assert.equal(l.saved, null); assert.equal(l.points, 0); assert.deepEqual(l.tests, [])
})
test('broken data from one learner does not break the page', () => {
  const l = learner({ email: 'e@example.com', name: 7, level: 'zz', words: null, saved_at: 'soon', steps: 3, days: [], tests: { a: null, b: {} } }, today)
  assert.equal(l.name, '7'); assert.equal(l.level, 'A1'); assert.equal(l.words, 0); assert.equal(l.saved, null); assert.equal(l.tests.length, 1)
})
