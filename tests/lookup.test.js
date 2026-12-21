import { test } from 'node:test'
import assert from 'node:assert/strict'
import { findWord, lookupAllowed, searchWords } from '../js/lookup.js'

const el = inside => ({ closest: sel => (inside && sel.split(',').map(s => s.trim()).includes(inside) ? {} : null) })

test('findWord finds a noun from its plural', () => {
  assert.equal(findWord('Häuser')?.word, 'Haus')
})
test('findWord finds a noun as written, ignoring punctuation and case', () => {
  assert.equal(findWord('Brötchen,')?.word, 'Brötchen')
  assert.equal(findWord('brötchen')?.word, 'Brötchen')
})
test('findWord finds a verb from a conjugated form', () => {
  assert.equal(findWord('gehe')?.de, 'gehen')
})
test('findWord returns null for unknown words', () => {
  assert.equal(findWord('xyzq'), null)
  assert.equal(findWord(''), null)
})
test('lookupAllowed keeps tests and exams closed', () => {
  assert.equal(lookupAllowed('/test/lesson/a1-01', el()), false)
  assert.equal(lookupAllowed('/exam/1', el()), false)
  assert.equal(lookupAllowed('/lesson/a1-01/reading', el()), true)
})
test('lookupAllowed ignores taps on buttons and answer choices', () => {
  assert.equal(lookupAllowed('/lesson/a1-01/reading', el('button')), false)
  assert.equal(lookupAllowed('/lesson/a1-01/practice', el('.choice')), false)
})
test('searchWords finds German by prefix, with or without umlauts, and English', () => {
  const de = q => searchWords(q).map(w => w.de)
  assert.ok(de('bro').includes('das Brötchen'))
  assert.ok(de('broetchen').includes('das Brötchen'))
  assert.ok(de('bread roll').includes('das Brötchen'))
  assert.equal(searchWords('  ').length, 0)
})
test('searchWords puts prefix matches first and lists each word once', () => {
  const r = searchWords('brot')
  assert.equal(r[0].de, 'das Brot')
  assert.equal(r.filter(w => w.de === 'das Brot').length, 1)
})
