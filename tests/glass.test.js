import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ACCENTS, accentVars, contrast } from '../js/look.js'
import { designs, blocks } from './designs.js'

const css = blocks('../css/glass.css'), app = blocks('../css/app.css')
const share = v => { const m = v?.match(/^color-mix\(in srgb, var\(--(\w+)\) (\d+)%/); assert.ok(m, `not a mix: ${v}`); return +m[2] / 100 }
const mix = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * k + parseInt(b.slice(i, i + 2), 16) * (1 - k)).toString(16).padStart(2, '0')).join('')
const glass = mode => ({ ...css[':root'], ...(mode === 'dark' ? css['[data-dark]'] : {}) })

test('words on glass stay readable, whatever lies behind, in all designs', () => {
  const all = designs()
  assert.equal(all.length, 20)
  for (const d of all) for (const behind of ['#000000', '#ffffff']) {
    const g = glass(d.mode)
    for (const kind of ['glass', 'glass-thick']) assert.ok(contrast(d.ink, mix(d.paper, behind, share(g[`--${kind}`] ?? g[kind]))) >= 4.5, `${d.name} ${d.mode} ink on ${kind} over ${behind}`)
  }
  // Quieter words only stand on the thick glass of the tutor, and there over the colours of the page
  for (const d of all) for (const behind of [d.sky, d.paper, d.sign]) assert.ok(contrast(d.soft, mix(d.paper, behind, share(glass(d.mode)['glass-thick']))) >= 4.5, `${d.name} ${d.mode} soft over ${behind}`)
})
test('glass lets light through', () => {
  for (const mode of ['light', 'dark']) { const g = glass(mode); assert.ok(share(g.glass) <= .76, mode); assert.ok(share(g.glass) < share(g['glass-thick'])) }
  assert.ok(share(glass('light').glass) <= .7)
})
test('the light behind the head of a page never makes quiet words hard to read', () => {
  for (const d of designs()) {
    const k = share(d.mode === 'dark' ? app['[data-dark]'].glow : app[':root'].glow)
    const signs = [d.sign, ...[...Object.values(ACCENTS).map(a => a[1]), '#000000', '#ffffff', '#ff0000', '#0000ff'].map(a => accentVars(a)[d.mode]['--sign'])]
    for (const s of signs) assert.ok(contrast(d.soft, mix(s, d.sky, k)) >= 4.5, `${d.name} ${d.mode} with ${s}`)
  }
})
test('people who asked for less glass or more contrast get solid bars', () => {
  const src = readFileSync(new URL('../css/glass.css', import.meta.url), 'utf8')
  assert.match(src, /prefers-reduced-transparency: reduce\), \(prefers-contrast: more\)\s*\{\s*:root, \[data-dark\] \{ --glass: var\(--paper\); --glass-thick: var\(--paper\); --blur: none;/)
  assert.match(src, /@supports not[^{]+\{\s*:root, \[data-dark\] \{ --glass: var\(--paper\); --glass-thick: var\(--paper\); \}/)
})
test('the chosen course stands out from the other one in all designs', () => {
  const css = readFileSync(new URL('../css/app.css', import.meta.url), 'utf8'), rule = sel => css.split('\n').flatMap(l => l.match(/[^{}]+\{[^{}]*\}/g) ?? []).find(r => r.split('{')[0].trim() === sel)?.split('{')[1] ?? ''
  const mark = rule('.courses .lens').match(/background: var\(--(\w+)\)/)?.[1], words = rule('.courses [aria-pressed=true], .courses [aria-pressed=true] .small').match(/color: var\(--(\w+)\)/)?.[1]
  assert.ok(mark && words, 'the mark and its words have colours of the design')
  for (const d of designs()) {
    const bar = mix(d.line, d.sky, .55)
    assert.ok(contrast(d[mark], bar) >= 3, `${d.name} ${d.mode} mark ${contrast(d[mark], bar).toFixed(2)}`)
    assert.ok(contrast(d[words], d[mark]) >= 4.5, `${d.name} ${d.mode} words`)
  }
})
