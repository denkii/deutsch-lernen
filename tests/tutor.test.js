import test from 'node:test'
import assert from 'node:assert/strict'
import { blocks, toSend, spoken, splitCorrection, parseSummary, ROLES, WHY } from '../js/tutor.js'
import { readFileSync } from 'node:fs'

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
test('the call summary has fixes and words, and skips other lines', () => {
  const s = parseSummary('✎ Ich habe gegeht → Ich bin gegangen | gehen takes sein\n+ das Brötchen | bread roll\nnoise')
  assert.deepEqual(s.fixes, [{ wrong: 'Ich habe gegeht', right: 'Ich bin gegangen', why: 'gehen takes sein' }])
  assert.deepEqual(s.words, [{ de: 'das Brötchen', en: 'bread roll' }])
  assert.deepEqual(parseSummary(''), { fixes: [], words: [] })
  assert.deepEqual(parseSummary('+ **die Brezel** | pretzel').words, [{ de: 'die Brezel', en: 'pretzel' }])
})
test('the role plays on the page are the ones the server knows', () => {
  const server = readFileSync(new URL('../supabase/functions/tutor/prompts.ts', import.meta.url), 'utf8')
  const ids = [...server.slice(server.indexOf('export const ROLES')).matchAll(/^  (\w+): \{/gm)].map(m => m[1])
  assert.deepEqual(ROLES.map(r => r.id), ids)
  assert.ok(ROLES.some(r => r.id === 'thema'))
  assert.ok(ROLES.every(r => r.name && r.en))
})
test('the limit message names 150 questions', () => assert.match(WHY.limit, /150/))

import { imageOk, parseStory } from '../js/tutor.js'
test('imageOk accepts a small JPEG data URL only', () => {
  assert.equal(imageOk('data:image/jpeg;base64,' + 'A'.repeat(1000)), true)
  assert.equal(imageOk('data:image/png;base64,AAAA'), false)
  assert.equal(imageOk('data:image/jpeg;base64,' + 'A'.repeat(1_600_000)), false)
  assert.equal(imageOk(''), false)
})
test('parseStory reads the title, the sentences and three questions', () => {
  const s = parseStory('# Ein Tag im Park\nAnna geht in den Park. Sie trifft Ben.\nDie Sonne scheint! Sie essen ein Eis.\n? Wo ist Anna? | Im Park.\n? Wen trifft sie? | Ben.\n? Was essen sie? | Ein Eis.')
  assert.equal(s.title, 'Ein Tag im Park')
  assert.deepEqual(s.sentences, ['Anna geht in den Park.', 'Sie trifft Ben.', 'Die Sonne scheint!', 'Sie essen ein Eis.'])
  assert.equal(s.questions.length, 3)
  assert.deepEqual(s.questions[1], { q: 'Wen trifft sie?', a: 'Ben.' })
})
test('parseStory gives null without a title', () => {
  assert.equal(parseStory('Anna geht in den Park.'), null)
  assert.equal(parseStory(''), null)
})
