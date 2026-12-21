import { test } from 'node:test'
import assert from 'node:assert/strict'
import { confettiPieces, celebrate } from '../js/motion.js'

const seeded = seed => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }

test('confetti pieces fly up in the four colours', () => {
  const p = confettiPieces(60, seeded(7))
  assert.equal(p.length, 60)
  assert.ok(p.every(x => x.vy < 0 && x.x >= 0 && x.x <= 1))
  assert.deepEqual([...new Set(p.map(x => x.colour))].sort(), ['accent', 'das', 'der', 'die'])
})
test('the same seed gives the same confetti', () => {
  assert.deepEqual(confettiPieces(20, seeded(3)), confettiPieces(20, seeded(3)))
})
test('no celebration when less motion is asked for', () => {
  assert.equal(celebrate({ calm: true }), false)
})
