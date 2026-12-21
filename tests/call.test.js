import test from 'node:test'
import assert from 'node:assert/strict'
import { vadStep, vadStart, takeSentences, callStep, callStart } from '../js/call.js'
import { WHY } from '../js/tutor.js'
import { store, keepWord } from '../js/store.js'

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

const listening = () => callStep(callStep(callStart(), { type: 'start' }), { type: 'answerDone', text: 'Guten Morgen!' })
test('a call goes round: listen, think, speak, listen', () => {
  let s = callStep(listening(), { type: 'spoke' })
  assert.equal(s.phase, 'listening'); assert.equal(s.mic, 'open')
  s = callStep(s, { type: 'heard', text: 'Hallo' })
  assert.equal(s.phase, 'thinking'); assert.equal(s.mic, 'closed'); assert.deepEqual(s.transcript.at(-1), { role: 'user', text: 'Hallo' })
  s = callStep(s, { type: 'answerText', text: 'Hallo! Was' })
  assert.equal(s.phase, 'speaking'); assert.equal(s.mic, 'closed')
  s = callStep(s, { type: 'spoke' }); assert.equal(s.phase, 'speaking', 'more of the answer is still coming')
  s = callStep(s, { type: 'answerDone', text: 'Hallo! Was möchten Sie?' })
  assert.equal(s.phase, 'speaking'); assert.equal(s.mic, 'closed')
  assert.deepEqual(s.transcript.at(-1), { role: 'assistant', text: 'Hallo! Was möchten Sie?' })
  s = callStep(s, { type: 'spoke' }); assert.equal(s.phase, 'listening'); assert.equal(s.mic, 'open')
})
test('the microphone is never open while the tutor speaks', () => {
  const events = [{ type: 'start' }, { type: 'answerText', text: 'Hi.' }, { type: 'mute' }, { type: 'answerDone', text: 'Hi.' }, { type: 'mute' }, { type: 'spoke' }, { type: 'typed', text: 'Ja' }, { type: 'answerText', text: 'Gut.' }, { type: 'answerDone', text: 'Gut.' }]
  let s = callStart()
  for (const e of events) { s = callStep(s, e); if (s.phase === 'speaking') assert.equal(s.mic, 'closed') }
})
test('typing is her turn too', () => {
  const s = callStep(callStep(listening(), { type: 'spoke' }), { type: 'typed', text: 'Ein Brötchen, bitte.' })
  assert.equal(s.phase, 'thinking'); assert.deepEqual(s.transcript.at(-1), { role: 'user', text: 'Ein Brötchen, bitte.' })
})
test('an error ends the call and keeps what was said', () => {
  for (const s of [callStep(callStart(), { type: 'start' }), listening(), callStep(callStep(listening(), { type: 'spoke' }), { type: 'heard', text: 'Ja' })]) {
    const e = callStep(s, { type: 'error', code: 'limit' })
    assert.equal(e.phase, 'ended'); assert.equal(e.message, WHY.limit); assert.deepEqual(e.transcript, s.transcript)
  }
})
test('two silent turns in a row end the call', () => {
  let s = callStep(listening(), { type: 'spoke' })
  s = callStep(s, { type: 'silent' }); assert.equal(s.phase, 'listening'); assert.match(s.hint, /still there/)
  s = callStep(s, { type: 'silent' }); assert.equal(s.phase, 'ended'); assert.match(s.message, /Are you still there\?/)
  const again = callStep(callStep(callStep(callStep(listening(), { type: 'spoke' }), { type: 'silent' }), { type: 'heard', text: 'Ja' }), { type: 'answerDone', text: 'Gut.' })
  assert.equal(callStep(callStep(again, { type: 'spoke' }), { type: 'silent' }).phase, 'listening', 'speaking in between starts the count again')
})
test('nothing understood: she can say it again', () => {
  const s = callStep(callStep(listening(), { type: 'spoke' }), { type: 'heard', text: '  ' })
  assert.equal(s.phase, 'listening'); assert.match(s.hint, /again/)
})
test('hanging up ends the call without a message', () => {
  const s = callStep(listening(), { type: 'hangup' })
  assert.equal(s.phase, 'ended'); assert.equal(s.message, '')
})
test('a word from the call joins her words once', () => {
  const id = 'a1-01:test-wort'
  delete store.state.cards[id]
  assert.equal(keepWord(id), true); assert.ok(store.state.cards[id].due <= Date.now())
  assert.equal(keepWord(id), false)
})
