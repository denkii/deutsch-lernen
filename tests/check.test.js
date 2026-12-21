import test from 'node:test'
import assert from 'node:assert/strict'
import { normalize, same, diffWords } from '../js/check.js'

test('ignores case, extra spaces and closing punctuation', () => {
  assert.ok(same('  ich komme  aus Spanien ', ['Ich komme aus Spanien.']))
})
test('accepts umlauts typed as ae, oe, ue and ß as ss', () => {
  assert.ok(same('Tuer', ['Tür']))
  assert.ok(same('gross', ['groß']))
  assert.ok(same('schoen', ['schön']))
})
test('a missing umlaut is a mistake', () => assert.ok(!same('schon', ['schön'])))
test('an empty answer is never right', () => assert.ok(!same('  ', ['', '.'])))
test('treats typographic and straight quotes alike', () => assert.equal(normalize('„Geht’s?“'), normalize('"Geht\'s?"')))
test('decomposed umlauts from a phone keyboard match', () => assert.ok(same('Tu\u0308r', ['Tür'])))
test('diffWords marks only the wrong words', () => {
  assert.deepEqual(diffWords('ich heise Ana', 'Ich heiße Ana.'), [
    { word: 'Ich', ok: true }, { word: 'heiße', ok: false }, { word: 'Ana.', ok: true }])
})
test('diffWords survives a skipped word', () => {
  assert.deepEqual(diffWords('ich aus Rom', 'Ich komme aus Rom').map(w => w.ok), [true, false, true, true])
})
