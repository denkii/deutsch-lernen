import test from 'node:test'
import assert from 'node:assert/strict'
import { vadStep, vadStart, takeSentences } from '../js/call.js'

// Feeds the level rms for ms milliseconds in steps of 20 ms.
const feed = (s, rms, ms) => { for (let t = 0; t < ms; t += 20) s = vadStep(s, rms, 20); return s }

test('she speaks, then stops: the turn is done', () => {
  let s = feed(vadStart(), 0.01, 400)
  s = feed(s, 0.2, 1000); assert.equal(s.phase, 'speech')
  s = feed(s, 0.01, 1300); assert.equal(s.phase, 'done'); assert.ok(!s.silent)
})
test('only background noise: done after a while, marked silent', () => {
  const s = feed(vadStart(), 0.01, 9000)
  assert.equal(s.phase, 'done'); assert.equal(s.silent, true)
})
test('a short knock does not count as speech', () => {
  let s = feed(vadStart(), 0.01, 400)
  for (let t = 0; t < 50; t += 10) s = vadStep(s, 0.3, 10)
  s = feed(s, 0.01, 1000)
  assert.equal(s.phase, 'wait'); assert.equal(s.loud, 0)
})
test('a turn never lasts longer than 30 seconds', () => {
  const s = feed(feed(vadStart(), 0.01, 400), 0.2, 31000)
  assert.equal(s.phase, 'done'); assert.ok(!s.silent)
})
test('sentences are cut where they end', () => {
  assert.deepEqual(takeSentences('Hallo! Wie geht'), { done: ['Hallo!'], rest: 'Wie geht' })
  assert.deepEqual(takeSentences('Das kostet z. B. 3.50 Euro. Ja'), { done: ['Das kostet z. B. 3.50 Euro.'], rest: 'Ja' })
  assert.deepEqual(takeSentences('Am 3. Mai? Gern.'), { done: ['Am 3. Mai?', 'Gern.'], rest: '' })
  assert.deepEqual(takeSentences('Das kostet 3.'), { done: [], rest: 'Das kostet 3.' })
  assert.deepEqual(takeSentences(''), { done: [], rest: '' })
})
test('speaking ends at once without a voice on the device', async () => {
  const { sayNow } = await import('../js/speech.js')
  const t = Date.now(); await sayNow('Hallo, wie geht es dir?'); assert.ok(Date.now() - t < 50)
})
