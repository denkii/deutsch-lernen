import test from 'node:test'
import assert from 'node:assert/strict'
import { fullPlural, ringParts } from '../js/ui.js'
import { levels, wordsOf } from '../data/index.js'
const p = (word, plural) => fullPlural({ word, plural })
test('plurals are written out', () => {
  assert.equal(p('Name', '-n'), 'Namen'); assert.equal(p('Land', '¨-er'), 'Länder'); assert.equal(p('Haus', '¨-er'), 'Häuser')
  assert.equal(p('Arzt', '¨-e'), 'Ärzte'); assert.equal(p('Apfel', '¨-'), 'Äpfel'); assert.equal(p('Abschluss', '¨-e'), 'Abschlüsse')
  assert.equal(p('Vater', '¨-'), 'Väter'); assert.equal(p('Lehrer', '-'), 'Lehrer'); assert.equal(p('Firma', 'Firmen'), 'Firmen')
})
test('no plural still shows its shorthand', () => {
  for (const l of levels) for (const le of l.lessons) for (const w of wordsOf(le)) if (w.plural) assert.ok(!/[-¨]/.test(fullPlural(w)) || w.word.includes('-'), w.de)
})
test('the app is called D Learning', async () => {
  const fs = await import('node:fs')
  const m = JSON.parse(fs.readFileSync(new URL('../manifest.webmanifest', import.meta.url), 'utf8'))
  assert.equal(m.name, 'D Learning Plattform'); assert.equal(m.short_name, 'D Learning')
  const page = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  assert.ok(page.includes('<title>D Learning</title>')); assert.ok(page.includes('name="apple-mobile-web-app-title" content="D Learning"'))
})
test('the ring fills to the share of the goal', () => {
  assert.equal(ringParts(5, 20).pct, 25); assert.equal(ringParts(30, 20).pct, 100); assert.equal(ringParts(3, 0).pct, 0)
  assert.match(ringParts(5, 20).dash, /^[\d.]+ [\d.]+$/)
})
