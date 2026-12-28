import { test } from 'node:test'
import assert from 'node:assert/strict'
import { speechParts, voiceKey } from '../js/voicekey.js'

test('speechParts splits sentences and keeps the speaker of a dialogue line', () => {
  assert.deepEqual(speechParts(['A: Guten Tag! Wie geht es?', 'B: Gut,\n danke.', 'Ich bin Ana.']), [
    { text: 'Guten Tag!', speaker: 0 }, { text: 'Wie geht es?', speaker: 0 }, { text: 'Gut, danke.', speaker: 1 }, { text: 'Ich bin Ana.', speaker: 0 }])
})
test('a date, a number or a short form does not end a sentence', () => {
  const texts = s => speechParts(s).map(p => p.text)
  assert.deepEqual(texts('Am 25. Mai habe ich Zeit. Du auch?'), ['Am 25. Mai habe ich Zeit.', 'Du auch?'])
  assert.deepEqual(texts('Das ist Dr. Weber, z. B. am 3. Tag.'), ['Das ist Dr. Weber, z. B. am 3. Tag.'])
  assert.deepEqual(texts('Ich bin 25.'), ['Ich bin 25.'])
  assert.deepEqual(texts('Ova e vtoroto. Јас сум Ана. Ти?'), ['Ova e vtoroto.', 'Јас сум Ана.', 'Ти?'])
})
test('voiceKey is short, stable and depends on the speaker', () => {
  assert.match(voiceKey('Ich bin Ana.'), /^[0-9a-z]{7}$/)
  assert.equal(voiceKey('Ich bin Ana.'), voiceKey('Ich bin Ana.'))
  assert.notEqual(voiceKey('Ich bin Ana.', 0), voiceKey('Ich bin Ana.', 1))
})
