// What an admin sees: one read-only panel per account.
import { h, de, button, icon, date } from '../ui.js'
import { learners } from '../store.js'
import { learner } from '../overview.js'
import { facts, levelBars } from './tests.js'

const row = t => h('li', {}, h('div', { class: 'plain' }, h('span', { class: 'stop-text' }, de(String(t.title ?? 'Test'), 'strong'), h('span', {}, date(t.t))), h('span', { class: t.passed ? 'score ok' : 'score' }, `${t.score} %`)))

function panel(l) {
  const bars = levelBars(l.steps, { started: true })
  return h('section', { class: 'panel' }, h('h2', {}, l.name),
    h('p', { class: 'muted' }, l.name !== l.email && [l.email, h('br')], l.saved ? `Level ${l.level}, last saved on ${date(l.saved)}` : 'Has not used the app yet.'),
    l.saved && [
      facts([['Points today', l.today], ['Points in total', l.points], ['Days in a row', l.streak], ['Words collected', l.words], ['Tests passed', `${l.passed} of ${l.tests.length}`]]),
      h('h3', {}, 'Lessons'), bars ?? h('p', { class: 'muted' }, 'No lesson started yet.'),
      h('h3', {}, 'Test results'), l.tests.length ? h('ul', { class: 'list flat' }, l.tests.slice(0, 20).map(row)) : h('p', { class: 'muted' }, 'No test finished yet.')])
}

export function adminView() {
  const box = h('div', { 'aria-live': 'polite' })
  const load = async () => {
    box.replaceChildren(h('p', { class: 'muted' }, 'Loading …'))
    try { box.replaceChildren(...(await learners()).map(r => panel(learner(r)))) } catch (e) {
      box.replaceChildren(h('div', { class: 'panel' }, ...(e?.code === '42501'
        ? [h('p', {}, 'Only an admin account can see this page. Sign in with yours.'), h('a', { class: 'btn', href: '#/account' }, 'Go to account')]
        : [h('p', {}, 'The overview could not be loaded. Check the connection and try again.'), button('Try again', load)])))
    }
  }
  load()
  return h('div', {}, h('a', { class: 'back', href: '#/account' }, icon('back'), 'Account'), h('h1', {}, 'All learners'),
    h('p', {}, 'You can look, but not change anything. Notes, written texts and single answers are not shown.'), box)
}
