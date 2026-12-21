import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scoreGame, gameNouns } from '../js/game.js'

test('five quick right answers: 5 points, 5 speed points, 2 streak points', () => {
  assert.deepEqual(scoreGame(Array(5).fill({ ok: true, ms: 900 })), { points: 12, best: 5 })
})
test('a wrong answer resets the streak and slow answers get no speed point', () => {
  const a = [{ ok: true, ms: 2000 }, { ok: true, ms: 2000 }, { ok: false, ms: 500 }, { ok: true, ms: 2000 }]
  assert.deepEqual(scoreGame(a), { points: 3, best: 2 })
})
test('no answers, no points', () => {
  assert.deepEqual(scoreGame([]), { points: 0, best: 0 })
})
test('gameNouns gives nouns with an article only, without plural-only nouns', () => {
  const words = [{ de: 'das Brot', article: 'das', word: 'Brot' }, { de: 'gehen' }, { de: 'die Leute', article: 'die', word: 'Leute', pluralOnly: true }]
  assert.deepEqual(gameNouns(words).map(w => w.de), ['das Brot'])
})
