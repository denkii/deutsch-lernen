import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync } from 'node:fs'
import { KEYS } from '../data/voice.js'
import { allLevels, wordsOf } from '../data/index.js'
import { speechParts, voiceKey } from '../js/voicekey.js'
import { hasVoice, canSay } from '../js/speech.js'

const keys = KEYS.split(' '), known = new Set(keys), folder = new URL('../voice/', import.meta.url)

test('every recording in the list is there, and nothing else', () => {
  assert.ok(keys.length > 7000)
  assert.deepEqual(readdirSync(folder).filter(f => f.endsWith('.mp3')).map(f => f.slice(0, -4)).sort(), [...known].sort())
  assert.ok(existsSync(new URL(`${keys[0]}.mp3`, folder)))
})
test('every word, example, conversation and dictation of both courses has a recording', () => {
  const missing = []
  const need = x => { for (const p of speechParts(x)) if (/\p{L}|\d/u.test(p.text) && !known.has(voiceKey(p.text, p.speaker))) missing.push(p.text) }
  for (const level of allLevels) for (const l of level.lessons) {
    for (const w of wordsOf(l)) { need(w.de); if (w.example) need(w.example) }
    need(l.listen?.x ?? []); need(l.dict ?? [])
  }
  assert.deepEqual(missing, [])
})
test('with recordings there is sound, also where the device has no voice', () => {
  assert.equal(hasVoice(), true)
  assert.equal(canSay('мајка'), true)
  assert.equal(canSay('Ова никој не го снимил.'), false)
  assert.equal(canSay('Das hat niemand aufgenommen.'), true)
})
