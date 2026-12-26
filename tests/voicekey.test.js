import { test } from 'node:test'
import assert from 'node:assert/strict'
import { speechParts, voiceKey } from '../js/voicekey.js'

test('speechParts splits sentences and keeps the speaker of a dialogue line', () => {
  assert.deepEqual(speechParts(['A: Guten Tag! Wie geht es?', 'B: Gut,\n danke.', 'Ich bin Ana.']), [
    { text: 'Guten Tag!', speaker: 0 }, { text: 'Wie geht es?', speaker: 0 }, { text: 'Gut, danke.', speaker: 1 }, { text: 'Ich bin Ana.', speaker: 0 }])
})
test('voiceKey is short, stable and depends on the speaker', () => {
  assert.match(voiceKey('Ich bin Ana.'), /^[0-9a-z]{7}$/)
  assert.equal(voiceKey('Ich bin Ana.'), voiceKey('Ich bin Ana.'))
  assert.notEqual(voiceKey('Ich bin Ana.', 0), voiceKey('Ich bin Ana.', 1))
})
