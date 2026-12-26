import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { settles, settle, glide, calm, moves, toTop, dropBar } from '../js/motion.js'

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')

test('cards settle on pages to look at, never on pages to practise on', () => {
  for (const p of ['', '/', '/words', '/tests', '/progress', '/account', '/style', '/level/a1', '/tasks', '/result/abc']) assert.equal(settles(p), true, p)
  for (const p of ['/lesson/a1-01/words', '/test/level/a1', '/test/lesson/a1-01', '/exam/1', '/call', '/call/cafe', '/game', '/cards', '/today', '/speak', '/task/x', '/placement', '/own/x', '/list/x', '/admin', '/admin/people', '/search']) assert.equal(settles(p), false, p)
})
test('without GSAP nothing is hidden and the lens still finds its place', () => {
  const touched = [], page = { children: [{ style: new Proxy({}, { set: (_, k) => touched.push(k) }) }] }
  assert.equal(globalThis.gsap, undefined)
  assert.equal(settle(page), false); assert.deepEqual(touched, [])
  const lens = { style: {} }
  glide(lens, { offsetLeft: 40, offsetWidth: 70 })
  assert.equal(lens.style.transform, 'translateX(40px)'); assert.equal(lens.style.width, '70px')
})
test('less motion in the app counts like less motion on the device', () => {
  const { document: doc, matchMedia: mm } = globalThis
  try {
    globalThis.matchMedia = () => ({ matches: false })
    globalThis.document = { documentElement: { classList: { contains: c => c === 'less-motion' } } }
    assert.equal(calm(), true)
    globalThis.document = { documentElement: { classList: { contains: () => false } } }
    assert.equal(calm(), false)
    globalThis.matchMedia = () => ({ matches: true })
    assert.equal(calm(), true)
  } finally { globalThis.document = doc; globalThis.matchMedia = mm }
})
test('smooth scrolling starts with a mouse, stops for less motion, and pages still jump to the top', () => {
  const saved = { Lenis: globalThis.Lenis, document: globalThis.document, matchMedia: globalThis.matchMedia, scrollTo: globalThis.scrollTo }
  const log = [], prefer = { fine: true, reduce: false }
  try {
    globalThis.document = { documentElement: { classList: { contains: () => false } } }
    globalThis.matchMedia = q => ({ matches: q.includes('reduced-motion') ? prefer.reduce : prefer.fine })
    globalThis.scrollTo = o => log.push(['native', o.top])
    globalThis.Lenis = class { constructor(o) { this.o = o; log.push(['start']) } scrollTo(y, o) { log.push(['lenis', y, o.immediate]) } destroy() { log.push(['stop']) } }
    moves(); moves(); toTop()
    prefer.reduce = true; moves(); toTop()
    prefer.reduce = false; prefer.fine = false; moves(); toTop()
    assert.deepEqual(log, [['start'], ['lenis', 0, true], ['stop'], ['native', 0], ['native', 0]])
  } finally { Object.assign(globalThis, saved) }
})
test('the libraries come from this site, before the app, and the security policy stays as it was', () => {
  const html = read('index.html'), at = s => html.indexOf(s)
  for (const lib of ['gsap', 'lenis']) { assert.ok(at(`<script src="vendor/${lib}.js" defer>`) > 0, lib); assert.ok(at(`vendor/${lib}.js`) < at('js/app.js')); assert.match(read('vendor/LICENSES.txt'), new RegExp(`== ${lib} ==`)); assert.ok(!read(`vendor/${lib}.js`).includes('sourceMappingURL')) }
  assert.ok(!/<script[^>]+https?:/.test(html))
  const csp = html.match(/Content-Security-Policy" content="([^"]+)"/)[1]
  assert.match(csp, /script-src 'self';/); assert.ok(!/unsafe-eval|script-src[^;]*unsafe-inline/.test(csp))
})
test('the drop also finds a pressed button, like the one of the chosen course', () => {
  const saved = { document: globalThis.document, ResizeObserver: globalThis.ResizeObserver }
  try {
    const lens = { style: {}, setAttribute() {} }, chosen = { offsetLeft: 90, offsetWidth: 80 }
    globalThis.document = { createElement: () => lens, documentElement: { classList: { contains: () => false } } }
    globalThis.ResizeObserver = class { constructor(f) { this.f = f } observe() { this.f() } }
    dropBar({ prepend() {}, querySelector: q => (q.includes('[aria-pressed=true]') ? chosen : null), scrollWidth: 1, clientWidth: 1 })
    assert.equal(lens.style.transform, 'translateX(90px)'); assert.equal(lens.style.width, '80px')
  } finally { Object.assign(globalThis, saved) }
})
