import { test } from 'node:test'
import assert from 'node:assert/strict'
import { phoneNumber, textOk, TEXT_MAX, relayKey, hashKey, relayLink } from '../js/texts.js'

test('phoneNumber keeps international numbers and cleans the spaces', () => {
  assert.equal(phoneNumber('+41 79 123 45 67'), '+41791234567')
  assert.equal(phoneNumber('0041 (79) 123-45-67'), '+41791234567')
  assert.equal(phoneNumber(' +389 70 123 456 '), '+38970123456')
})
test('phoneNumber refuses numbers without a country code or with letters', () => {
  assert.equal(phoneNumber('079 123 45 67'), null)
  assert.equal(phoneNumber('+41 79 abc'), null)
  assert.equal(phoneNumber('+0 1234567'), null)
  assert.equal(phoneNumber('+41 12'), null)
  assert.equal(phoneNumber(''), null)
})
test('textOk wants some text and at most TEXT_MAX letters', () => {
  assert.equal(textOk('Hallo!'), true)
  assert.equal(textOk('   '), false)
  assert.equal(textOk('x'.repeat(TEXT_MAX)), true)
  assert.equal(textOk('x'.repeat(TEXT_MAX + 1)), false)
})
test('relayKey is long and different every time, hashKey is a stable hex hash', async () => {
  const a = relayKey(), b = relayKey()
  assert.match(a, /^[A-Za-z0-9_-]{32}$/)
  assert.notEqual(a, b)
  assert.equal(await hashKey('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
})
test('relayLink puts the key into the address of the texts function', () => {
  assert.equal(relayLink('https://x.supabase.co', 'k-1'), 'https://x.supabase.co/functions/v1/texts?key=k-1')
})
