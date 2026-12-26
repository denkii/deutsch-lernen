import { h, icon } from './ui.js'
import { store, onChange, startAccount, setCourse } from './store.js'
import { useCourse, courseOf } from '../data/index.js'
import { stable } from './state.js'
import { styleOf, wear } from './look.js'
import { stop, showSound } from './speech.js'
import { tap } from './feel.js'
import { calm, moves, toTop, settle, settles, page, dropBar } from './motion.js'
import { home, levelView, lessonView, wordsView, listView, placementView } from './views/learn.js'
import { tasksView, taskView } from './views/tasks.js'
import { adminView, peopleView } from './views/admin.js'
import { learnerView } from './views/admin-learner.js'
import { newTaskView, copyTaskView, tasksListView, checkView, listsView, listEditView } from './views/admin-tasks.js'
import { tutorPage, tutorDrawn } from './views/tutor.js'
import { speakView, todayView } from './views/speak.js'
import { examView } from './views/exam.js'
import { callView, endCall } from './views/call.js'
import { openWord, searchView } from './views/lookup.js'
import { cardsView, gameView } from './views/game.js'
import { lookupAllowed, wordAt } from './lookup.js'
import { ownView } from './views/own.js'
import { ownListView, ownEditView, emailsView } from './views/admin-own.js'
import { watchBadges } from './views/badges.js'
import { styleView } from './views/style.js'
import { testsView, testView, resultView, progressView, accountView, syncText } from './views/tests.js'

// Some pages redraw when what they show has changed: "live" ones with progress or tasks from
// elsewhere, "work" ones with tasks, "lists" ones with word lists, "personal" ones when somebody signs in or out.
const watch = {
  live: () => stable([store.state, store.work]),
  work: () => stable([store.user?.id ?? '', store.work]),
  lists: () => stable([store.user?.id ?? '', store.work.lists]),
  lessons: () => stable([store.user?.id ?? '', store.work.lessons, store.work.loaded]),
  personal: () => store.user?.id ?? '',
}
const routes = [
  [/^\/?$/, home, 'Learn', 'live'], [/^\/level\/([\w-]+)$/, levelView, 'Learn', 'live'], [/^\/lesson\/([\w-]+)\/(\w+)$/, lessonView, 'Learn'],
  [/^\/words$/, wordsView, 'Words'], [/^\/list\/([\w-]+)$/, listView, 'Words', 'lists'], [/^\/tasks$/, tasksView, 'Learn', 'live'], [/^\/task\/([\w-]+)$/, taskView, 'Learn', 'work'],
  [/^\/tests$/, testsView, 'Tests', 'live'], [/^\/test\/(level|lesson)\/([\w-]+)$/, testView, 'Tests'],
  [/^\/own\/([\w-]+)$/, ownView, 'Learn', 'lessons'], [/^\/admin\/own$/, ownListView, 'Account', 'personal'], [/^\/admin\/own\/([\w-]+)$/, ownEditView, 'Account', 'personal'], [/^\/admin\/emails$/, emailsView, 'Account', 'personal'],
  [/^\/call(?:\/(\w+))?$/, callView, 'Learn'], [/^\/search$/, searchView, 'Words'], [/^\/cards$/, cardsView, 'Words'], [/^\/game$/, gameView, 'Learn'], [/^\/today$/, todayView, 'Learn'], [/^\/speak$/, speakView, 'Learn'], [/^\/exam\/(\d)$/, examView, 'Tests'],
  [/^\/result\/([\w-]+)$/, resultView, 'Tests'], [/^\/progress$/, progressView, 'Progress', 'live'], [/^\/account$/, accountView, 'Account', 'personal'], [/^\/style$/, styleView, 'Account', 'personal'],
  [/^\/admin$/, adminView, 'Account', 'personal'], [/^\/admin\/people$/, peopleView, 'Account', 'personal'], [/^\/admin\/person\/([\w-]+)(?:\/(\w+))?$/, learnerView, 'Account', 'personal'], [/^\/admin\/tasks(?:\/(\w+))?$/, tasksListView, 'Account', 'personal'], [/^\/admin\/copy\/([\w-]+)$/, copyTaskView, 'Account', 'personal'], [/^\/admin\/new(?:\/([\w-]+))?$/, newTaskView, 'Account', 'personal'],
  [/^\/admin\/task\/([\w-]+)$/, checkView, 'Account', 'personal'], [/^\/admin\/lists$/, listsView, 'Account', 'personal'], [/^\/admin\/list\/([\w-]+)$/, listEditView, 'Account', 'personal'], [/^\/placement$/, placementView, 'Learn'],
]
const main = document.querySelector('main')
let mode, shown = '', first = true

const NAV = [['Learn', '#/', 'learn'], ['Words', '#/words', 'words'], ['Tests', '#/tests', 'tests'], ['Progress', '#/progress', 'progress'], ['Account', '#/account', 'user']]
// The links stay in place and only their state changes, so the drop behind them can glide from one to the next.
const nav = document.querySelector('#nav')
const links = NAV.map(([t, href, i]) => h('a', { href, 'data-tab': t }, icon(i), h('span', {}, t)))
nav.replaceChildren(...links)
const moveDrop = dropBar(nav)
let marked = ''
function drawNav(active) {
  for (const a of links) {
    if (a.dataset.tab === active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current')
    if (a.dataset.tab === 'Account') a.lastChild.textContent = store.user ? 'Account' : 'Sign in'
  }
  if (marked !== active) { marked = active; moveDrop() }
}
let active = 'Learn', opened = 0
// A link to a lesson or test opens the course it belongs to; every other page shows the course she chose.
function rightCourse(path) {
  const chosen = store.state.profile.course ?? 'de', ref = path.match(/^\/(?:level|lesson|test\/level|test\/lesson)\/([\w-]+)/)?.[1]
  const want = ref ? courseOf(ref) : /^\/(exam|placement)\b/.test(path) ? 'de' : chosen
  if (want === chosen) useCourse(want); else setCourse(want)
}
function render(keepPlace, shared) {
  const path = location.hash.slice(1)
  // Somebody's saved progress often arrives a moment after the page: that still counts as opening it.
  page.opening = !keepPlace || performance.now() - opened < 350
  if (!keepPlace) opened = performance.now()
  main.classList.toggle('opening', page.opening && settles(path))
  let el = null
  mode = undefined
  rightCourse(path); showSound()
  tutorPage(path)
  for (const [re, view, tab, kind] of routes) {
    const m = path.match(re)
    if (m) { el = view(...m.slice(1)); active = tab; mode = kind; break }
  }
  el ??= h('div', { class: 'panel' }, h('h1', {}, 'Page not found'), h('p', {}, 'This page does not exist, or the result is saved on another device.'), h('a', { class: 'btn', href: '#/' }, 'Go to my lessons'))
  document.body.classList.toggle('in-admin', path.startsWith('/admin'))
  main.replaceChildren(el); drawNav(active); tutorDrawn()
  if (page.opening && settles(path)) settle(el, { shared })
  shown = watch[mode]?.()
  const title = el.querySelector('h1')
  document.title = title && path.length > 1 ? `${title.textContent} – D Learning` : 'D Learning'
  if (keepPlace) return
  toTop()
  if (!first && title) { title.tabIndex = -1; title.focus({ preventScroll: true }) }
  first = false
}
// Tap a German or Macedonian word to see what it means.
document.addEventListener('click', e => {
  if (e.defaultPrevented || e.button !== 0 || String(getSelection?.() ?? '').trim()) return
  if (!e.target.closest?.('main, #tutor .chat') || !lookupAllowed(location.hash.slice(1), e.target)) return
  const found = wordAt(e.clientX, e.clientY)
  if (found && found.length > 1) openWord(found)
})

// The lesson card on the first page grows into the lesson, and back. Only the card is handed to the browser for that:
// everything else stays the real page, so a tap counts at once. All other pages simply open.
const isHome = p => p === '' || p === '/', isLesson = p => p.startsWith('/lesson/')
let last = location.hash.slice(1)
addEventListener('hashchange', () => {
  const from = last, to = last = location.hash.slice(1)
  endCall(); stop()
  const grows = (isHome(from) && isLesson(to)) || (isLesson(from) && isHome(to))
  if (grows && document.startViewTransition && !calm() && !document.hidden) document.startViewTransition(() => render(false, true)).finished.catch(() => {})
  else render()
})
const showLatin = () => { document.documentElement.dataset.latin = store.state.profile.latin === false ? 'off' : 'on' }
onChange(() => {
  showLatin()
  const style = styleOf(store.state.profile)
  if (style && wear(style)) moves()
  drawNav(active)
  document.querySelector('#storage').hidden = store.storageOk || !!store.user
  const sync = document.querySelector('#sync')
  if (sync) sync.textContent = syncText()
  if (mode && watch[mode]() !== shown) render(true)
  watchBadges()
})
// A small tick for every tap on something that does something.
document.addEventListener('click', e => { if (e.isTrusted && e.target.closest?.('button, .btn, #nav a, a.sign, .continue, .quick, .plan, .scene-card, .call-hero, .choice, .token, .letter, .chip, .style-card, label.look, label.swatch, label.font-pick')) tap() }, true)
document.querySelector('.skip').addEventListener('click', () => main.focus())
showLatin()
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', moves)
moves()
render()
startAccount().catch(e => console.warn('account', e))
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {})
