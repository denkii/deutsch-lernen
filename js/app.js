import { h, icon } from './ui.js'
import { store, onChange, startAccount } from './store.js'
import { stable } from './state.js'
import { stop } from './speech.js'
import { home, levelView, lessonView, wordsView, placementView } from './views/learn.js'
import { adminView } from './views/admin.js'
import { testsView, testView, resultView, progressView, accountView, syncText } from './views/tests.js'

// "live" pages redraw when progress arrives from another device,
// "personal" ones when somebody signs in or out
const routes = [
  [/^\/?$/, home, 'Learn', true], [/^\/level\/(\w+)$/, levelView, 'Learn', true], [/^\/lesson\/([\w-]+)\/(\w+)$/, lessonView, 'Learn'],
  [/^\/words$/, wordsView, 'Words'], [/^\/tests$/, testsView, 'Tests', true], [/^\/test\/(level|lesson)\/([\w-]+)$/, testView, 'Tests'],
  [/^\/result\/([\w-]+)$/, resultView, 'Tests'], [/^\/progress$/, progressView, 'Progress', true], [/^\/account$/, accountView, 'Account', false, true], [/^\/admin$/, adminView, 'Account', false, true], [/^\/placement$/, placementView, 'Learn'],
]
const main = document.querySelector('main')
let live = false, personal = false, shown = '', shownUser, first = true

const NAV = [['Learn', '#/', 'learn'], ['Words', '#/words', 'words'], ['Tests', '#/tests', 'tests'], ['Progress', '#/progress', 'progress'], ['Account', '#/account', 'user']]
function drawNav(active) {
  document.querySelector('#nav').replaceChildren(...NAV.map(([t, href, i]) => h('a', { href, 'aria-current': t === active ? 'page' : undefined }, icon(i), t === 'Account' && !store.user ? 'Sign in' : t)))
}
let active = 'Learn'
function render(keepPlace) {
  const path = location.hash.slice(1)
  let el = null
  live = personal = false
  shownUser = store.user?.id
  for (const [re, view, tab, isLive, isPersonal] of routes) {
    const m = path.match(re)
    if (m) { el = view(...m.slice(1)); active = tab; live = !!isLive; personal = !!isPersonal; break }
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
  const sync = document.querySelector('#sync')
  if (sync) sync.textContent = syncText()
  if ((personal && store.user?.id !== shownUser) || (live && stable(store.state) !== shown)) render(true)
})
document.querySelector('.skip').addEventListener('click', () => main.focus())
render()
startAccount().catch(e => console.warn('account', e))
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {})
