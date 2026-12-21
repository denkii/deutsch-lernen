import { h, icon } from './ui.js'
import { store, onChange, startAccount } from './store.js'
import { stable } from './state.js'
import { stop } from './speech.js'
import { home, levelView, lessonView, wordsView, placementView } from './views/learn.js'
import { testsView, testView, resultView, progressView, accountView } from './views/tests.js'

// "live" pages redraw when progress arrives from another device
const routes = [
  [/^\/?$/, home, 'Learn', true], [/^\/level\/(\w+)$/, levelView, 'Learn', true], [/^\/lesson\/([\w-]+)\/(\w+)$/, lessonView, 'Learn'],
  [/^\/words$/, wordsView, 'Words'], [/^\/tests$/, testsView, 'Tests', true], [/^\/test\/(level|lesson)\/([\w-]+)$/, testView, 'Tests'],
  [/^\/result\/([\w-]+)$/, resultView, 'Tests'], [/^\/progress$/, progressView, 'Progress', true], [/^\/account$/, accountView, 'Account'], [/^\/placement$/, placementView, 'Learn'],
]
const main = document.querySelector('main')
let live = false, shown = '', first = true

const NAV = [['Learn', '#/', 'learn'], ['Words', '#/words', 'words'], ['Tests', '#/tests', 'tests'], ['Progress', '#/progress', 'progress'], ['Account', '#/account', 'user']]
function drawNav(active) {
  document.querySelector('#nav').replaceChildren(...NAV.map(([t, href, i]) => h('a', { href, 'aria-current': t === active ? 'page' : undefined }, icon(i), t === 'Account' && !store.user ? 'Sign in' : t)))
}
let active = 'Learn'
function render(keepPlace) {
  const path = location.hash.slice(1)
  let el = null
  live = false
  for (const [re, view, tab, isLive] of routes) {
    const m = path.match(re)
    if (m) { el = view(...m.slice(1)); active = tab; live = !!isLive; break }
  }
  el ??= h('div', { class: 'panel' }, h('h1', {}, 'Page not found'), h('p', {}, 'This page does not exist, or the result is saved on another device.'), h('a', { class: 'btn', href: '#/' }, 'Go to my lessons'))
  main.replaceChildren(el); drawNav(active)
  shown = stable(store.state)
  const title = el.querySelector('h1')
  document.title = title && path.length > 1 ? `${title.textContent} – Deutsch lernen` : 'Deutsch lernen'
  if (keepPlace) return
  scrollTo(0, 0)
  if (!first && title) { title.tabIndex = -1; title.focus({ preventScroll: true }) }
  first = false
}
addEventListener('hashchange', () => { stop(); render() })
onChange(() => {
  drawNav(active)
  document.querySelector('#storage').hidden = store.storageOk || !!store.user
  if (live && stable(store.state) !== shown) render(true)
})
document.querySelector('.skip').addEventListener('click', () => main.focus())
render()
startAccount().catch(e => console.warn('account', e))
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {})
