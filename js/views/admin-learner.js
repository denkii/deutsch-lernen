// Everything about one learner, on six short pages.
import { h, de, button, date, toast, bar, word } from '../ui.js'
import { STEPS, allLevels as levels } from '../../data/index.js'
import { levelLabel } from '../lang.js'
import { langOf } from '../script.js'
import { learnerDetail, setGoal, getNote, saveNote, getRival, setRival } from '../admin.js'
import { concerns, skills, wordStats, calendar, lastActive, ago, average } from '../insights.js'
import { bars, heat, parts, table } from '../charts.js'
import { admin, back, loaded, everything, taskRow } from './admin.js'
import { facts } from './tests.js'
import { startList } from './admin-tasks.js'

const PAGES = [['', 'Overview'], ['lessons', 'Lessons'], ['words', 'Words'], ['tests', 'Tests'], ['tasks', 'Tasks'], ['notes', 'My notes']]

export function learnerView(id, page = '') {
  if (!PAGES.some(([p]) => p === page)) return null
  const get = () => Promise.all([everything(), learnerDetail(id), getNote(id), getRival(id)])
  return admin('Learners', back('#/admin/people', 'Learners'), loaded(`person/${id}`, get, ([[list, tasks], detail, note, rival], reload) => {
    const l = list.find(x => x.id === id)
    if (!l) return h('div', { class: 'panel' }, h('h1', {}, 'This account no longer exists'))
    return [h('div', { class: 'admin-head' }, h('div', {}, h('h1', {}, l.name), h('p', { class: 'muted' }, [l.name !== l.email && l.email, `level ${l.level}`, `last active: ${ago(lastActive(l)).toLowerCase()}`].filter(Boolean).join(', '))), h('div', { class: 'row' }, h('a', { class: 'btn', href: `#/admin/new/${id}` }, 'Give a task'))),
      h('nav', { class: 'steps', 'aria-label': 'About this learner' }, PAGES.map(([p, name]) => h('a', { href: `#/admin/person/${id}${p && `/${p}`}`, 'aria-current': p === page ? 'page' : undefined }, name))),
      VIEWS[page]({ l, detail, note, rival, list, mine: tasks.filter(t => t.user_id === id), reload })]
  }))
}

// Two people compare their points of the week.
function duelForm(l, rival, list, reload) {
  const others = list.filter(x => x.id !== l.id), pick = h('select', { name: 'rival' }, h('option', { value: '' }, 'Nobody'), others.map(x => h('option', { value: x.id, selected: x.id === rival }, x.name)))
  return h('form', { class: 'panel form', onsubmit: async e => {
    e.preventDefault()
    try { await setRival(l.id, pick.value); toast(pick.value ? 'Duel started' : 'Duel ended'); reload() } catch { toast('Not saved. Check the connection and try again.') }
  } }, h('h2', {}, 'Duel'), h('p', {}, `${l.name} and the other person see each other’s first name and points of the week on their start page.`), h('label', {}, 'Compete with', pick), h('button', { class: 'btn quiet' }, 'Save duel'))
}

const VIEWS = {
  ''({ l, detail, mine, rival, list, reload }) {
    const worries = concerns(l, mine)
    const input = h('input', { type: 'number', name: 'goal', min: '0', max: '2000', step: '1', inputmode: 'numeric', value: l.goal ? String(l.goal) : '' })
    const goal = h('form', { class: 'panel form', onsubmit: async e => {
      e.preventDefault()
      try { await setGoal(l.id, Number(input.value)); toast(Number(input.value) ? 'Weekly goal saved' : 'Weekly goal removed'); reload() } catch { toast('Not saved. Check the connection and try again.') }
    } }, h('h2', {}, 'Weekly goal'), l.goal && h('div', { class: 'wide-bar' }, h('p', {}, h('strong', {}, `${l.week} of ${l.goal}`), ' points this week'), bar(l.week, l.goal, 'Points this week')),
    h('label', {}, 'Points per week, empty for no goal', input), h('button', { class: 'btn quiet' }, 'Save goal'))
    return [worries.length > 0 && h('div', { class: 'note' }, h('strong', {}, 'Worth a look: '), worries.join('. '), '.'),
      facts([['Points this week', l.week], ['Points in total', l.points], ['Days in a row', l.streak], ['Words collected', l.words], ['Tests passed', `${l.passed} of ${l.tests.length}`], ['Test average', l.tests.length ? `${average(l.tests.map(t => t.score).filter(Number.isFinite)) ?? 0} %` : '–'], ['Open tasks', mine.filter(t => !t.done_at && !t.handed_at).length], ['Tutor questions, 7 days', detail.tutor ?? 0]]),
      h('section', { class: 'panel' }, h('h2', {}, 'Practice in the last half year'), heat(calendar(l))), goal, duelForm(l, rival, list, reload)]
  },
  lessons({ l }) {
    const started = level => level.lessons.some(x => STEPS.some(([s]) => l.steps[`${x.id}/${s}`])) || l.steps[`${level.id}/test`]
    const shown = levels.filter(x => started(x) || (x.course === 'de' && x.name === l.level))
    const cell = (key, name) => { const s = l.steps[key]?.s; return h('td', { class: s === undefined ? 'none' : `mark ${s >= 80 ? 'm3' : s >= 60 ? 'm2' : 'm1'}`, 'data-tip': s === undefined ? undefined : `${name}: ${s} %${l.steps[key].t ? `, ${date(l.steps[key].t)}` : ''}` }, s === undefined ? '–' : String(s)) }
    return [h('p', { class: 'muted' }, 'Best result of every step in per cent. Grammar, writing and speaking count as 100 when they are done.'),
      shown.map(level => [h('h2', {}, `${levelLabel(level)}: ${level.title}`), l.steps[`${level.id}/test`] && h('p', {}, `Level test: ${l.steps[`${level.id}/test`].s} %`),
        h('div', { class: 'table', tabindex: '0', role: 'region', 'aria-label': `Lessons ${levelLabel(level)}` }, h('table', { class: 'grid-table' }, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Lesson'), STEPS.map(([, n]) => h('th', { scope: 'col' }, n)), h('th', { scope: 'col' }, 'Test'))),
          h('tbody', {}, level.lessons.map(x => h('tr', {}, h('th', { scope: 'row', lang: langOf(x.title) }, x.title), STEPS.map(([s, n]) => cell(`${x.id}/${s}`, n)), cell(`${x.id}/test`, 'Test'))))))])]
  },
  words({ l, detail }) {
    const s = wordStats(detail.cards)
    if (!s.total) return h('p', { class: 'panel' }, 'No words collected yet. They appear after the first word exercise.')
    return [h('section', { class: 'panel' }, h('h2', {}, `${s.total} words`), parts(s.groups, 'words')),
      h('h2', {}, 'Hardest words'), s.hard.length ? [h('ul', { class: 'words' }, s.hard.map(c => h('li', {}, h('div', { class: 'grow' }, h('p', {}, word(c.w)), h('p', {}, c.w.en)), h('span', { class: 'score' }, `${c.no} ${c.no === 1 ? 'mistake' : 'mistakes'}`)))),
        h('div', { class: 'row' }, button('Make a word list from these', () => startList(`Practice for ${l.name}`, s.hard.map(c => ({ de: c.w.article ? `${c.w.de}${c.w.pluralOnly ? ' (Pl.)' : c.w.plural ? `, ${c.w.plural}` : ''}` : c.w.de, en: c.w.en, example: c.w.example })))))] : h('p', { class: 'panel' }, 'No word goes wrong again and again.')]
  },
  tests({ detail }) {
    const tests = Object.values(detail.tests ?? {}).sort((a, b) => (b.t ?? 0) - (a.t ?? 0)), sk = skills(tests)
    if (!tests.length) return h('p', { class: 'panel' }, 'No test finished yet.')
    return [sk.length > 0 && h('section', { class: 'panel' }, h('h2', {}, 'Right answers per part'), bars(sk.map(s => ({ name: s.name, percent: s.percent, text: `${s.percent} %`, tip: `${s.points} of ${s.max} right` })))),
      h('h2', {}, 'All tests'), h('ul', { class: 'list' }, tests.map(t => h('li', {}, h('details', { class: 'test-row' }, h('summary', {}, h('span', { class: 'stop-text' }, de(String(t.title ?? 'Test'), 'strong'), h('span', {}, date(t.t))), h('span', { class: t.passed ? 'score ok' : 'score' }, `${t.score} %`)),
        bars((Array.isArray(t.sections) ? t.sections : []).filter(s => s?.max > 0).map(s => ({ name: String(s.name), percent: Math.round((s.points / s.max) * 100), text: `${s.points} / ${s.max}` }))))))),
      table(['Test', 'Date', 'Result'], tests.map(t => [t.title, date(t.t), `${t.score} %`]))]
  },
  tasks: ({ mine }) => mine.length ? h('ul', { class: 'list' }, mine.map(t => taskRow(t))) : h('p', { class: 'panel' }, 'No tasks yet.'),
  notes({ l, note, reload }) {
    const area = h('textarea', { rows: '10', maxlength: '4000', name: 'note' }); area.value = note
    return h('form', { class: 'panel form', onsubmit: async e => {
      e.preventDefault()
      try { await saveNote(l.id, area.value.trim()); toast('Note saved'); reload() } catch { toast('Not saved. Check the connection and try again.') }
    } }, h('label', {}, `Only admins see this. ${l.name} cannot read it.`, area), h('button', { class: 'btn' }, 'Save note'))
  },
}
