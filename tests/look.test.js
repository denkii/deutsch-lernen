import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PLAIN, ACCENTS, FONTS, SIZES, CARDS, FIXED, cleanStyle, styleOf, accentVars, contrast } from '../js/look.js'
import { emptyState, mergeState } from '../js/state.js'
import { designs } from './designs.js'

test('whatever is stored, the look stays usable', () => {
  for (const bad of [null, 'x', [], { theme: 'constructor', mode: 'pink', accent: 'red;}', font: 'toString', size: 9, home: 'today', calm: 'yes' }]) assert.deepEqual(cleanStyle(bad), PLAIN)
  assert.notEqual(cleanStyle(null).home, PLAIN.home, 'a copy, so nobody changes the original')
})
test('the start page keeps the order somebody chose, and never loses the lessons', () => {
  assert.deepEqual(cleanStyle({ home: ['plan', 'plan', 'toString'] }).home, ['plan', ...FIXED])
  assert.deepEqual(cleanStyle({ home: ['levels', 'quick', 'continue'] }).home, ['levels', 'quick', 'continue'])
  assert.deepEqual(PLAIN.home, Object.keys(CARDS))
})
test('vibration and sounds are only part of a style once somebody set them', () => {
  assert.ok(!('haptics' in cleanStyle({})) && !('sounds' in cleanStyle({ sounds: 'no' })))
  assert.equal(cleanStyle({ haptics: false }).haptics, false)
})
test('a design chosen before this page existed still counts', () => {
  const s = styleOf({ goal: 20, theme: 'ubahn', look: 'dark', t: 3 })
  assert.equal(s.theme, 'ubahn'); assert.equal(s.mode, 'dark')
  assert.equal(styleOf({ goal: 20, t: 0 }), null)
  assert.equal(styleOf({ theme: 'ubahn', style: { theme: 'ortsschild', t: 9 } }).theme, 'ortsschild')
})

test('changing the look before signing in does not overwrite name and goal', () => {
  const guest = { ...emptyState(), profile: { goal: 20, level: 'a1', t: 0, style: { t: 9, theme: 'alpen' } } }
  const account = { ...emptyState(), profile: { goal: 40, level: 'a2', name: 'X', t: 5 } }
  for (const m of [mergeState(guest, account), mergeState(account, guest)]) {
    assert.equal(m.profile.name, 'X'); assert.equal(m.profile.goal, 40); assert.equal(m.profile.level, 'a2'); assert.equal(m.profile.style.theme, 'alpen')
  }
  assert.ok(!('style' in mergeState(emptyState(), account).profile))
  const older = { ...account, profile: { ...account.profile, t: 99, style: { t: 2, theme: 'ubahn' } } }
  assert.equal(mergeState(guest, older).profile.style.theme, 'alpen'); assert.equal(mergeState(guest, older).profile.name, 'X')
  assert.ok(!('style' in mergeState({ ...account, profile: { ...account.profile, style: 'x' } }, emptyState()).profile))
})

test('every colour somebody picks stays readable, in all designs, light and dark', () => {
  const all = Object.values(ACCENTS).map(a => a[1]), step = ['00', '40', '80', 'c0', 'ff']
  for (const r of step) for (const g of step) for (const b of step) all.push(`#${r}${g}${b}`)
  const pages = { light: [], dark: [] }
  for (const d of designs()) pages[d.mode].push(d.paper, d.sky)
  assert.equal(pages.dark.length, 20)
  for (const hex of all) for (const mode of ['light', 'dark']) {
    const v = accentVars(hex)[mode]
    assert.ok(contrast(v['--sign-ink'], v['--sign']) >= 4.5, `${hex} ${mode} text on the button`)
    assert.ok(contrast(v['--strike'], v['--sign']) >= 1.8, `${hex} ${mode} strike`)
    for (const page of pages[mode]) {
      assert.ok(contrast(v['--data'], page) >= 3, `${hex} ${mode} marks on ${page}`)
      assert.ok(contrast(v['--edge'], page) >= 1.3, `${hex} ${mode} edge on ${page}`)
    }
    for (const x of Object.values(v)) assert.match(x, /^#[0-9a-f]{6}$/)
  }
})
test('the colours offered are the colours shown', () => {
  assert.equal(Object.keys(ACCENTS).length, 9); assert.equal(Object.keys(FONTS).length, 5); assert.deepEqual(Object.keys(SIZES), ['s', 'm', 'l', 'xl'])
  for (const [id, [, hex]] of Object.entries(ACCENTS)) assert.equal(accentVars(hex).light['--sign'], hex, id)
})
test('theme.js and look.js know the same designs, fonts and sizes', () => {
  const theme = readFileSync(new URL('../js/theme.js', import.meta.url), 'utf8'), css = readFileSync(new URL('../css/themes.css', import.meta.url), 'utf8')
  for (const d of new Set(designs().map(x => x.name))) { assert.ok(theme.includes(`${d}: [`), d); assert.equal(cleanStyle({ theme: d }).theme, d) }
  for (const f of Object.keys(FONTS)) assert.ok(css.includes(`[data-font=${f}]`), f)
  for (const s of Object.keys(SIZES)) assert.ok(s === 'm' || css.includes(`[data-size=${s}]`), s)
})
