import test from 'node:test'
import assert from 'node:assert/strict'
import { tones, getFeel, setFeel, tap } from '../js/feel.js'

const memory = (start = {}) => { const m = new Map(Object.entries(start)); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) } }

test('a right answer rises, a wrong one falls', () => {
  const up = tones('right'), down = tones('wrong')
  assert.equal(up.length, 2); assert.ok(up[1].f > up[0].f)
  assert.ok(down.length >= 2); assert.ok(down.at(-1).f < down[0].f)
  assert.ok(tones('done').length >= 3)
  for (const n of [...up, ...down, ...tones('done'), ...tones('tap')]) assert.ok(n.f > 0 && n.len > 0 && n.at >= 0)
})

test('vibration and sounds are on until switched off', () => {
  const s = memory()
  assert.deepEqual(getFeel(s), { haptics: true, sounds: true })
  setFeel({ sounds: false }, s)
  assert.deepEqual(getFeel(s), { haptics: true, sounds: false })
  assert.deepEqual(getFeel(memory({ 'deutsch-lernen:feel': '{broken' })), { haptics: true, sounds: true })
})

test('with vibration off a tap touches nothing', () => {
  let touched = 0
  const doc = { createElement: () => { touched++; return {} }, body: { append: () => touched++ } }
  const nav = { vibrate: () => touched++, userAgent: 'iPhone' }
  assert.equal(tap({ doc, nav, feel: { haptics: false, sounds: true } }), false)
  assert.equal(touched, 0)
  assert.equal(tap({ doc: null, nav, feel: { haptics: true, sounds: true }, ios: false }), true)
  assert.equal(touched, 1)
})
