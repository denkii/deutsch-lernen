import test from 'node:test'
import assert from 'node:assert/strict'
import { blocks, toSend, spoken, splitCorrection } from '../js/tutor.js'

const say = (role, content) => ({ role, content })
test('answers become paragraphs, lists and bold words, nothing else', () => {
  assert.deepEqual(blocks('Use **der**.\n\n- **der** Tisch\n- <b>x</b>\n# Title'), [
    { type: 'p', lines: [[{ t: 'Use ', b: false }, { t: 'der', b: true }, { t: '.', b: false }]] },
    { type: 'ul', lines: [[{ t: 'der', b: true }, { t: ' Tisch', b: false }], [{ t: '<b>x</b>', b: false }]] },
    { type: 'p', lines: [[{ t: 'Title', b: false }]] }])
})
test('single stars disappear, but not in sums', () => {
  assert.deepEqual(blocks('Try *Ich* and **bin** now.')[0].lines[0].map(p => p.t), ['Try Ich and ', 'bin', ' now.']); assert.equal(blocks('2 * 3 * 4')[0].lines[0][0].t, '2 * 3 * 4'); assert.equal(blocks('* der Hund')[0].type, 'ul')
})
test('half an answer never shows stray marks', () => assert.deepEqual(blocks('Das ist **gu'), [{ type: 'p', lines: [[{ t: 'Das ist gu', b: false }]] }]))
test('a correction is its own line and is not read aloud', () => {
  const text = '✎ Ich **bin** müde. (sein)\nWarum bist du müde?'
  assert.deepEqual(blocks(text).map(b => b.type), ['fix', 'p']); assert.equal(spoken(text), 'Warum bist du müde?')
})
test('only the end of a long chat is sent, and it starts with the learner', () => {
  const long = Array.from({ length: 30 }, (_, i) => say(i % 2 ? 'assistant' : 'user', `m${i}`)).concat(say('user', 'last'))
  const sent = toSend(long)
  assert.equal(sent[0].role, 'user'); assert.equal(sent.at(-1).content, 'last'); assert.ok(sent.length <= 12)
  assert.deepEqual(toSend([say('user', 'a'.repeat(8000)), say('assistant', 'b'), say('user', 'c'.repeat(3000))]).map(m => m.content.length), [3000])
})
test('a correction for the teacher is split into text and comment', () => {
  assert.deepEqual(splitCorrection('Ich bin **müde**.\nTschüss!\n---\nGood work.'), { corrected: 'Ich bin müde.\nTschüss!', comment: 'Good work.' })
  assert.deepEqual(splitCorrection('Nur Text'), { corrected: 'Nur Text', comment: '' })
})
