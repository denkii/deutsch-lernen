import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyState, clean, mergeState, streak, pointsOn, dayKey, loadLocal, saveLocal } from '../js/state.js'

const st = patch => ({ ...emptyState(), ...patch })

test('merge keeps the best score of each step', () => {
  const a = st({ steps: { 'a1-01/read': { s: 100, t: 1 } } })
  const b = st({ steps: { 'a1-01/read': { s: 50, t: 2 }, 'a1-01/words': { s: 100, t: 2 } } })
  const m = mergeState(a, b)
  assert.equal(m.steps['a1-01/read'].s, 100)
  assert.equal(m.steps['a1-01/words'].s, 100)
})
test('merge takes the latest review of a card', () => {
  const m = mergeState(st({ cards: { x: { box: 4, due: 9, t: 1 } } }), st({ cards: { x: { box: 0, due: 3, t: 5 } } }))
  assert.equal(m.cards.x.box, 0)
})
test('points from two devices on one day add up, and merging twice changes nothing', () => {
  const a = st({ days: { '2026-12-21': { phone: 5 } } })
  const b = st({ days: { '2026-12-21': { laptop: 7 } } })
  const m = mergeState(a, b)
  assert.equal(pointsOn(m, '2026-12-21'), 12)
  assert.deepEqual(mergeState(m, b), m)
  assert.deepEqual(mergeState(b, a), m)
})
test('tests from both devices are kept, newest 80 only', () => {
  const many = Object.fromEntries(Array.from({ length: 90 }, (_, i) => [`t${i}`, { t: i }]))
  const m = mergeState(st({ tests: many }), st({ tests: { z: { t: 1000 } } }))
  assert.equal(Object.keys(m.tests).length, 80)
  assert.ok(m.tests.z && m.tests.t89 && !m.tests.t0)
})
test('garbage from storage or server becomes a usable state', () => {
  for (const bad of [null, 'x', 5, [], { steps: 3, cards: null }]) assert.deepEqual(clean(bad).steps, {})
})
test('streak counts back from today, or from yesterday if today is still open', () => {
  const s = st({ days: { '2026-12-19': { d: 1 }, '2026-12-20': { d: 3 } } })
  assert.equal(streak(s, new Date(2026, 11, 21, 9)), 2)
  assert.equal(streak(s, new Date(2026, 11, 22, 9)), 0)
  s.days['2026-12-21'] = { d: 1 }
  assert.equal(streak(s, new Date(2026, 11, 21, 9)), 3)
})
test('dayKey uses the local day', () => assert.equal(dayKey(new Date(2026, 0, 5, 0, 30)), '2026-01-05'))
test('blocked or corrupted storage does not throw', () => {
  const broken = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('full') } }
  assert.deepEqual(loadLocal('guest', broken), emptyState())
  assert.equal(saveLocal('guest', emptyState(), broken), false)
  assert.deepEqual(loadLocal('guest', { getItem: () => '{oops' }), emptyState())
})
