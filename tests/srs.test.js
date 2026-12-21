import test from 'node:test'
import assert from 'node:assert/strict'
import { review, due, DAY } from '../js/srs.js'

test('right answers push a card further away each time', () => {
  let c, now = 1000, gaps = []
  for (let i = 0; i < 7; i++) { c = review(c, true, now); gaps.push((c.due - now) / DAY) }
  assert.deepEqual(gaps, [1, 3, 7, 14, 30, 60, 60])
})
test('a wrong answer brings the card back at once', () => {
  const c = review({ box: 5, due: 0, t: 0, ok: 5, no: 0 }, false, 1000)
  assert.equal(c.box, 0); assert.equal(c.due, 1000); assert.equal(c.no, 1)
})
test('due lists the most overdue first', () => {
  assert.deepEqual(due({ a: { due: 50 }, b: { due: 10 }, c: { due: 500 } }, 100), ['b', 'a'])
})
