// The admin area: the frame around every page, the overview and the list of learners.
import { h, button, icon, date, toast, bar } from '../ui.js'
import { store } from '../store.js'
import { stable } from '../state.js'
import { learners, allTasks } from '../admin.js'
import { learner } from '../overview.js'
import { taskState, dueText, doneLate, isLate, byHand, RATINGS } from '../tasks.js'
import { summary, concerns, latest, dailyTotals, sortLearners, lastActive, ago, average, learnersCsv } from '../insights.js'
import { columns, spark } from '../charts.js'
import { download } from '../mail.js'

const TABS = [['Overview', '#/admin'], ['Learners', '#/admin/people'], ['Tasks', '#/admin/tasks'], ['Word lists', '#/admin/lists'], ['Own lessons', '#/admin/own'], ['Emails', '#/admin/emails'], ['Texts', '#/admin/texts']]
export function admin(tab, ...content) {
  const links = TABS.map(([t, href]) => h('a', { href, 'aria-current': t === tab ? 'page' : undefined }, t)), nav = h('nav', { class: 'admin-nav', 'aria-label': 'Admin area' }, links)
  // on a phone the tabs are wider than the screen: bring the current one to the middle
  requestAnimationFrame(() => { const a = links.find(l => l.hasAttribute('aria-current')); if (a) nav.scrollLeft += a.getBoundingClientRect().left - (nav.clientWidth - a.offsetWidth) / 2 - nav.getBoundingClientRect().left })
  return h('div', { class: 'admin' }, nav, ...content)
}
export const back = (href, label) => h('a', { class: 'back', href }, icon('back'), label)
export const head = (title, ...actions) => h('div', { class: 'admin-head' }, h('h1', {}, title), h('div', { class: 'row' }, actions))
export const people = async () => (await learners()).map(r => learner(r))
export const everything = () => Promise.all([people(), allTasks()])
export const saveCsv = (name, text) => { download(new File([text], name, { type: 'text/csv' })); toast('Saved. Open the file with Excel or Numbers.') }

// Shows what was loaded last at once, asks the server, and draws again only if something is different.
// While somebody types into the page it is left alone.
const kept = new Map()
const waitingBoxes = () => h('div', { class: 'skeleton', role: 'status' }, h('span', { class: 'sr' }, 'Loading …'), h('i'), h('i'), h('i'))
export function loaded(name, get, draw) {
  const box = h('div', {}), key = () => `${store.user?.id}/${name}`
  let typed = false
  box.addEventListener('input', () => { typed = true })
  const put = data => { typed = false; box.replaceChildren(...[draw(data, reload)].flat(4).filter(Boolean)) }
  const reload = async () => { typed = false; await load() }
  async function load() {
    const before = kept.get(key())
    try {
      if (!store.user) throw { code: '42501' } // the page is drawn again after signing in
      const id = key(), data = await get(), print = stable(data)
      if (id !== key()) return
      kept.set(id, { data, print })
      if (!typed && (box.firstElementChild?.matches('.skeleton, .failed') || before?.print !== print)) put(data)
    } catch (e) {
      if (e?.code !== '42501') console.warn('admin', e)
      if (e?.code === '42501') kept.clear()
      else if (before && !box.querySelector('.skeleton, .failed')) { toast('These numbers could not be refreshed. Check the connection.'); return }
      box.replaceChildren(h('div', { class: 'panel failed' }, ...(e?.code === '42501'
        ? [h('p', {}, 'Only an admin account can see this page. Sign in with yours.'), h('a', { class: 'btn', href: '#/account' }, 'Go to account')]
        : [h('p', {}, 'This could not be loaded. Check the connection and try again.'), button('Try again', () => { box.replaceChildren(waitingBoxes()); load() })])))
    }
  }
  const old = store.user && kept.get(key())
  if (old) put(old.data); else box.replaceChildren(waitingBoxes())
  load()
  return box
}

// done_at tells the admin about exercises; the learner's own device reports it.
export function taskRow(t, name, pick) {
  const state = taskState(t), late = isLate(t)
  const under = [name, state === 'done' ? `Done on ${date(t.done_at)}${doneLate(t) ? ', late' : ''}` : state === 'waiting' ? `Handed in on ${date(t.handed_at)}` : dueText(t.due) || `Given on ${date(t.created_at)}`].filter(Boolean).join('. ')
  const right = { open: late ? 'Late' : 'Open', waiting: 'Correct', again: late ? 'Late' : 'Sent back', done: byHand(t) ? RATINGS[t.rating] : t.score != null ? `${t.score} %` : 'Done' }[state]
  return h('li', { class: pick ? 'pickable' : '' }, pick, h('a', { href: `#/admin/task/${t.id}` }, h('span', { class: 'stop-text' }, h('strong', {}, t.title), h('span', { class: late ? 'late' : '' }, under)), h('span', { class: state === 'done' ? 'score ok' : late ? 'score late' : 'score' }, right)))
}

const tile = (name, value, under, href) => h(href ? 'a' : 'div', { class: 'tile', href }, h('span', { class: 'tile-name' }, name), h('strong', {}, String(value)), h('span', { class: 'tile-under' }, under))

export function adminView() {
  return admin('Overview', head('Overview', h('a', { class: 'btn', href: '#/admin/new' }, 'Give a task')), loaded('all', everything, ([list, tasks]) => {
    const s = summary(list, tasks), nameOf = id => list.find(l => l.id === id)?.name
    const waiting = tasks.filter(t => taskState(t) === 'waiting')
    const look = list.filter(l => l.id !== store.user.id).map(l => [l, concerns(l, tasks)]).filter(([, c]) => c.length)
    const news = latest(list, tasks)
    const diff = s.points - s.before
    return [h('div', { class: 'tiles' },
      tile('Active this week', `${s.active} of ${s.people}`, s.active === s.people ? 'Everybody has practised' : 'have collected points', '#/admin/people'),
      tile('Points this week', s.points, diff === 0 ? 'As many as last week by now' : `${Math.abs(diff)} ${diff > 0 ? 'more' : 'fewer'} than last week by now`),
      tile('To correct', s.waiting, s.waiting ? 'Something is waiting for you' : 'Nothing is waiting', '#/admin/tasks/waiting'),
      tile('Open tasks', s.open, s.late ? `${s.late} of them late` : 'None is late', `#/admin/tasks/${s.late ? 'late' : 'open'}`),
      tile('Test average', s.score === null ? '–' : `${s.score} %`, 'in the last 30 days')),
    h('section', { class: 'panel' }, h('h2', {}, 'Points per day, everybody together'), columns(dailyTotals(list, 30), 'Points per day in the last 30 days')),
    h('div', { class: 'two' },
      h('section', {}, waiting.length > 0 && [h('h2', {}, 'To correct'), h('ul', { class: 'list' }, waiting.map(t => taskRow(t, nameOf(t.user_id))))],
        h('h2', {}, 'Worth a look'), look.length ? h('ul', { class: 'list' }, look.map(([l, c]) => h('li', {}, h('a', { href: `#/admin/person/${l.id}` }, h('span', { class: 'stop-text' }, h('strong', {}, l.name), c.map(x => h('span', {}, x))))))) : h('p', { class: 'panel' }, 'Everybody is on track.')),
      h('section', {}, h('h2', {}, 'Latest results'), news.length ? h('ul', { class: 'list' }, news.map(n => h('li', {}, h('a', { href: n.href }, h('span', { class: 'stop-text' }, h('strong', {}, n.what), h('span', {}, `${n.who}, ${date(n.t)}`)), h('span', { class: n.ok ? 'score ok' : 'score' }, n.result))))) : h('p', { class: 'panel' }, 'Results show up here after the first test or task.'))),
    h('p', { class: 'muted fine' }, 'You see results, word levels and the texts and recordings handed in for a task. Notes, tutor chats and all other texts stay private.')]
  }))
}

let sort = ['active', true], search = ''
export function peopleView() {
  return admin('Learners', head('Learners'), loaded('all', everything, ([list, tasks]) => {
    const rows = h('tbody'), headRow = h('tr')
    const cols = [['name', 'Name'], ['level', 'Level'], ['active', 'Last active'], ['week', 'This week'], [null, 'Last 14 days'], ['streak', 'Days in a row'], ['words', 'Words'], ['score', 'Tests'], [null, 'Open tasks']]
    const draw = () => {
      headRow.replaceChildren(...cols.map(([id, name]) => h('th', { scope: 'col', 'aria-sort': id && sort[0] === id ? (sort[1] ? 'descending' : 'ascending') : undefined }, id ? h('button', { type: 'button', onclick: () => { sort = [id, sort[0] === id ? !sort[1] : !['name', 'level'].includes(id)]; draw(); headRow.querySelector('[aria-sort] button')?.focus() } }, name) : name)))
      const found = sortLearners(list, ...sort).filter(l => `${l.name} ${l.email}`.toLowerCase().includes(search.trim().toLowerCase()))
      rows.replaceChildren(...(found.length ? found.map(l => {
        const mine = tasks.filter(t => t.user_id === l.id), open = mine.filter(t => ['open', 'again'].includes(taskState(t))), late = open.filter(t => isLate(t)).length
        const score = average(l.tests.map(t => t.score).filter(Number.isFinite))
        const cell = (i, ...x) => h('td', { 'data-name': cols[i][1] }, ...x)
        return h('tr', {}, h('th', { scope: 'row' }, h('a', { href: `#/admin/person/${l.id}` }, l.name), l.id === store.user.id && h('span', { class: 'muted' }, ' (you)')),
          cell(1, l.level), cell(2, ago(lastActive(l))), cell(3, h('span', {}, l.goal ? `${l.week} of ${l.goal}` : String(l.week)), l.goal && bar(l.week, l.goal, 'Weekly goal')), cell(4, spark(l.recent)),
          cell(5, String(l.streak)), cell(6, String(l.words)), cell(7, score === null ? '–' : `${score} %`), cell(8, String(open.length), late > 0 && h('span', { class: 'late' }, `, ${late} late`)))
      }) : [h('tr', {}, h('td', { colspan: '9' }, 'Nobody has this name.'))]))
    }
    draw()
    const find = h('input', { type: 'search', 'aria-label': 'Find a learner', placeholder: 'Find a learner', value: search, oninput: e => { search = e.target.value; draw() } })
    return [h('div', { class: 'filters' }, list.length > 4 && find, button('Save as a spreadsheet', () => saveCsv('learners.csv', learnersCsv(list, tasks)), 'btn quiet')),
      h('div', { class: 'people' }, h('table', {}, h('thead', {}, headRow), rows)),
      h('p', { class: 'muted fine' }, 'New accounts are made in Supabase: Authentication, Users, Add user.')]
  }))
}
