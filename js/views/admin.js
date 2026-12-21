// The admin area: who is learning, what is waiting to be corrected, and one page per person.
import { h, de, button, icon, date, toast } from '../ui.js'
import { store } from '../store.js'
import { learners, allTasks, setGoal } from '../admin.js'
import { learner } from '../overview.js'
import { taskState, dueText, doneLate, RATINGS } from '../tasks.js'
import { dayKey } from '../state.js'
import { facts, levelBars } from './tests.js'

// Loads, then draws. Says what is wrong if the server refuses or cannot be reached.
export function loaded(get, draw) {
  const box = h('div', { 'aria-live': 'polite' })
  const load = async () => {
    box.replaceChildren(h('p', { class: 'muted' }, 'Loading …'))
    try {
      if (!store.user) throw { code: '42501' } // the page is drawn again after signing in
      box.replaceChildren(...[draw(await get(), load)].flat(3).filter(Boolean))
    } catch (e) {
      if (e?.code !== '42501') console.warn('admin', e)
      box.replaceChildren(h('div', { class: 'panel' }, ...(e?.code === '42501'
        ? [h('p', {}, 'Only an admin account can see this page. Sign in with yours.'), h('a', { class: 'btn', href: '#/account' }, 'Go to account')]
        : [h('p', {}, 'This could not be loaded. Check the connection and try again.'), button('Try again', load)])))
    }
  }
  load()
  return box
}
export const back = (href, label) => h('a', { class: 'back', href }, icon('back'), label)
export const people = async () => (await learners()).map(r => learner(r))

// done_at tells the admin about exercises; the learner's own device reports it.
export function taskRow(t, name) {
  const state = taskState(t), late = state !== 'done' && state !== 'waiting' && t.due && t.due < dayKey()
  const under = [name, state === 'done' ? `Done on ${date(t.done_at)}${doneLate(t) ? ', late' : ''}` : state === 'waiting' ? `Handed in on ${date(t.handed_at)}` : dueText(t.due) || `Given on ${date(t.created_at)}`].filter(Boolean).join('. ')
  const right = { open: late ? 'Late' : 'Open', waiting: 'Correct', again: late ? 'Late' : 'Sent back', done: t.kind === 'text' ? RATINGS[t.rating] : t.score != null ? `${t.score} %` : 'Done' }[state]
  return h('li', {}, h('a', { href: `#/admin/task/${t.id}` }, h('span', { class: 'stop-text' }, h('strong', {}, t.title), h('span', { class: late ? 'late' : '' }, under)), h('span', { class: state === 'done' ? 'score ok' : 'score' }, right)))
}

export function adminView() {
  return h('div', {}, back('#/account', 'Account'), h('h1', {}, 'Admin area'),
    h('div', { class: 'row' }, h('a', { class: 'btn', href: '#/admin/new' }, 'Give a task'), h('a', { class: 'btn quiet', href: '#/admin/lists' }, 'Word lists')),
    loaded(() => Promise.all([people(), allTasks()]), ([list, tasks]) => {
      const nameOf = id => list.find(l => l.id === id)?.name
      const waiting = tasks.filter(t => taskState(t) === 'waiting')
      return [waiting.length > 0 && [h('h2', {}, 'To correct'), h('ul', { class: 'list' }, waiting.map(t => taskRow(t, nameOf(t.user_id))))],
        h('h2', {}, 'Learners'), h('ul', { class: 'list' }, list.map(l => {
          const open = tasks.filter(t => t.user_id === l.id && ['open', 'again'].includes(taskState(t))).length
          return h('li', {}, h('a', { href: `#/admin/person/${l.id}` }, h('span', { class: 'stop-text' }, h('strong', {}, l.name), h('span', {}, l.saved ? `Level ${l.level}, ${l.goal ? `${l.week} of ${l.goal}` : l.week} points this week` : 'Has not used the app yet')), h('span', { class: 'score' }, open ? `${open} open ${open === 1 ? 'task' : 'tasks'}` : 'No open tasks')))
        })),
        h('p', { class: 'muted' }, 'You see results and the texts handed in for a task. Notes and all other texts stay private.')]
    }))
}

const testRow = t => h('li', {}, h('div', { class: 'plain' }, h('span', { class: 'stop-text' }, de(String(t.title ?? 'Test'), 'strong'), h('span', {}, date(t.t))), h('span', { class: t.passed ? 'score ok' : 'score' }, `${t.score} %`)))

function activity(l) {
  const top = Math.max(1, ...l.recent.map(d => d.points))
  return h('ol', { class: 'week two' }, l.recent.map(({ day, points }) => h('li', { 'aria-label': `${date(day)}: ${points} points` }, h('span', { class: 'n' }, points ? String(points) : ''), h('span', { class: 'col', style: `height:${Math.max(3, (points / top) * 90)}px` }), h('span', {}, String(day.getDate())))))
}

export function learnerView(id) {
  return h('div', {}, back('#/admin', 'Admin area'), loaded(() => Promise.all([people(), allTasks()]), ([list, tasks], reload) => {
    const l = list.find(x => x.id === id)
    if (!l) return h('div', { class: 'panel' }, h('h1', {}, 'This account no longer exists'))
    const mine = tasks.filter(t => t.user_id === id)
    const input = h('input', { type: 'number', name: 'goal', min: '0', max: '2000', step: '1', inputmode: 'numeric', value: l.goal ? String(l.goal) : '' })
    const goal = h('form', { class: 'panel form', onsubmit: async e => {
      e.preventDefault()
      try { await setGoal(id, Number(input.value)); toast(Number(input.value) ? 'Weekly goal saved' : 'Weekly goal removed'); reload() } catch { toast('Not saved. Check the connection and try again.') }
    } }, h('h2', {}, 'Weekly goal'), h('label', {}, 'Points per week, empty for no goal', input), h('button', { class: 'btn quiet' }, 'Save goal'))
    return [h('h1', {}, l.name), h('p', { class: 'muted' }, l.name !== l.email && [l.email, h('br')], l.saved ? `Level ${l.level}, last saved on ${date(l.saved)}` : 'Has not used the app yet.'),
      h('div', { class: 'row' }, h('a', { class: 'btn', href: `#/admin/new/${id}` }, 'Give a task')),
      h('h2', {}, 'Tasks'), mine.length ? h('ul', { class: 'list' }, mine.map(t => taskRow(t))) : h('p', { class: 'muted' }, 'No tasks yet.'),
      h('h2', {}, 'Last 14 days'), activity(l),
      facts([['Points today', l.today], ['Points this week', l.goal ? `${l.week} / ${l.goal}` : l.week], ['Points in total', l.points], ['Days in a row', l.streak], ['Words collected', l.words], ['Tests passed', `${l.passed} of ${l.tests.length}`]]),
      goal, h('h2', {}, 'Lessons'), levelBars(l.steps, { started: true }) ?? h('p', { class: 'muted' }, 'No lesson started yet.'),
      h('h2', {}, 'Test results'), l.tests.length ? h('ul', { class: 'list' }, l.tests.slice(0, 20).map(testRow)) : h('p', { class: 'muted' }, 'No test finished yet.')]
  }))
}
