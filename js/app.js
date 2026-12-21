import { h, icon } from './ui.js'
import { store, onChange, startAccount } from './store.js'
import { stable } from './state.js'
import { stop } from './speech.js'
import { home, levelView, lessonView, wordsView, listView, placementView } from './views/learn.js'
import { tasksView, taskView } from './views/tasks.js'
import { adminView, learnerView } from './views/admin.js'
import { newTaskView, checkView, listsView, listEditView } from './views/admin-tasks.js'
import { testsView, testView, resultView, progressView, accountView, syncText } from './views/tests.js'

// Some pages redraw when what they show has changed: "live" ones with progress or tasks from
// elsewhere, "work" ones with tasks, "lists" ones with word lists, "personal" ones when somebody signs in or out.
const watch = {
  live: () => stable([store.state, store.work]),
  work: () => stable([store.user?.id ?? '', store.work]),
  lists: () => stable([store.user?.id ?? '', store.work.lists]),
  personal: () => store.user?.id ?? '',
}
const routes = [
  [/^\/?$/, home, 'Learn', 'live'], [/^\/level\/(\w+)$/, levelView, 'Learn', 'live'], [/^\/lesson\/([\w-]+)\/(\w+)$/, lessonView, 'Learn'],
  [/^\/words$/, wordsView, 'Words'], [/^\/list\/([\w-]+)$/, listView, 'Words', 'lists'], [/^\/tasks$/, tasksView, 'Learn', 'live'], [/^\/task\/([\w-]+)$/, taskView, 'Learn', 'work'],
  [/^\/tests$/, testsView, 'Tests', 'live'], [/^\/test\/(level|lesson)\/([\w-]+)$/, testView, 'Tests'],
  [/^\/result\/([\w-]+)$/, resultView, 'Tests'], [/^\/progress$/, progressView, 'Progress', 'live'], [/^\/account$/, accountView, 'Account', 'personal'],
  [/^\/admin$/, adminView, 'Account', 'personal'], [/^\/admin\/person\/([\w-]+)$/, learnerView, 'Account', 'personal'], [/^\/admin\/new(?:\/([\w-]+))?$/, newTaskView, 'Account', 'personal'],
  [/^\/admin\/task\/([\w-]+)$/, checkView, 'Account', 'personal'], [/^\/admin\/lists$/, listsView, 'Account', 'personal'], [/^\/admin\/list\/([\w-]+)$/, listEditView, 'Account', 'personal'], [/^\/placement$/, placementView, 'Learn'],
]
const main = document.querySelector('main')
let mode, shown = '', first = true

const NAV = [['Learn', '#/', 'learn'], ['Words', '#/words', 'words'], ['Tests', '#/tests', 'tests'], ['Progress', '#/progress', 'progress'], ['Account', '#/account', 'user']]
function drawNav(active) {
  document.querySelector('#nav').replaceChildren(...NAV.map(([t, href, i]) => h('a', { href, 'aria-current': t === active ? 'page' : undefined }, icon(i), t === 'Account' && !store.user ? 'Sign in' : t)))
}
let active = 'Learn'
function render(keepPlace) {
  const path = location.hash.slice(1)
  let el = null
  mode = undefined
  for (const [re, view, tab, kind] of routes) {
    const m = path.match(re)
    if (m) { el = view(...m.slice(1)); active = tab; mode = kind; break }
  }
  el ??= h('div', { class: 'panel' }, h('h1', {}, 'Page not found'), h('p', {}, 'This page does not exist, or the result is saved on another device.'), h('a', { class: 'btn', href: '#/' }, 'Go to my lessons'))
  main.replaceChildren(el); drawNav(active)
  shown = watch[mode]?.()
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
  if (mode && watch[mode]() !== shown) render(true)
})
document.querySelector('.skip').addEventListener('click', () => main.focus())
render()
startAccount().catch(e => console.warn('account', e))
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {})
