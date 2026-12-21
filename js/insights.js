// The sums behind the admin area. No server, no page. "list" is what learner() makes of each account.
import { pointsOn, dayKey } from './state.js'
import { taskState, isLate, lastDays, weekPoints } from './tasks.js'
import { wordById } from '../data/index.js'

const shift = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12)
export const daysBetween = (a, b) => Math.round((shift(b, 0) - shift(a, 0)) / 86400000)
const openTask = t => ['open', 'again'].includes(taskState(t))

// The last day with points, as a Date, or null.
export function lastActive(l) {
  const key = Object.keys(l.days).filter(d => /^\d{4}-\d\d-\d\d$/.test(d) && pointsOn(l, d)).sort().at(-1)
  if (!key) return null
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}
export const ago = (day, today = new Date()) => { const n = day ? daysBetween(day, today) : null; return n === null ? 'Never' : n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : `${n} days ago` }
export const average = list => (list.length ? Math.round(list.reduce((n, x) => n + x, 0) / list.length) : null)

// Points of everybody together, one entry per day.
export function dailyTotals(list, n, today = new Date()) {
  return list.reduce((sum, l) => sum.map((d, i) => ({ day: d.day, points: d.points + lastDays(l, n, today)[i].points })), lastDays({ days: {} }, n, today))
}

export function summary(list, tasks, today = new Date()) {
  const weekAgo = shift(today, -7)
  // Same weekday last week, so Monday is compared with Monday and not with a full week.
  return {
    active: list.filter(l => l.week > 0).length,
    people: list.length,
    points: list.reduce((n, l) => n + l.week, 0),
    before: list.reduce((n, l) => n + weekPoints(l, weekAgo), 0),
    open: tasks.filter(openTask).length,
    late: tasks.filter(t => isLate(t, undefined, today)).length,
    waiting: tasks.filter(t => taskState(t) === 'waiting').length,
    score: average(list.flatMap(l => l.tests).filter(t => t.t >= shift(today, -30).getTime() && Number.isFinite(t.score)).map(t => t.score)),
  }
}

// Why a learner may need help, most pressing first. Empty if all is well.
export function concerns(l, tasks, today = new Date()) {
  const out = [], mine = tasks.filter(t => t.user_id === l.id), last = lastActive(l), late = mine.filter(t => isLate(t, undefined, today)).length
  if (late) out.push(`${late} late ${late === 1 ? 'task' : 'tasks'}`)
  if (!l.saved || !last) out.push('Has not started yet')
  else if (daysBetween(last, today) >= 4) out.push(`No practice for ${daysBetween(last, today)} days`)
  const test = l.tests[0]
  if (test && !test.passed && test.t >= shift(today, -14).getTime()) out.push(`Did not pass: ${test.title} (${test.score} %)`)
  const weekday = (today.getDay() + 6) % 7
  if (l.goal && weekday >= 3 && l.week < l.goal * (weekday / 7)) out.push(`${l.goal - l.week} points missing for the weekly goal`)
  return out
}

// What happened lately: tests taken, tasks finished, texts handed in.
export function latest(list, tasks, n = 8) {
  const name = id => list.find(l => l.id === id)?.name ?? 'Somebody'
  return [
    ...list.flatMap(l => l.tests.filter(t => t.t).map(t => ({ t: t.t, who: l.name, what: String(t.title ?? 'Test'), result: `${t.score} %`, ok: !!t.passed, href: `#/admin/person/${l.id}/tests` }))),
    ...tasks.filter(t => t.kind !== 'test' && (t.handed_at || t.done_at)).map(t => ({ t: Date.parse(t.handed_at ?? t.done_at), who: name(t.user_id), what: t.title, result: t.handed_at ? 'Handed in' : 'Done', ok: !t.handed_at, href: `#/admin/task/${t.id}` })),
  ].sort((a, b) => b.t - a.t).slice(0, n)
}

// Right answers per part of the tests, in per cent.
export function skills(tests) {
  const sum = {}
  for (const t of tests) for (const s of Array.isArray(t.sections) ? t.sections : []) {
    if (!s?.name || !(s.max > 0)) continue
    const x = (sum[s.name] ??= { name: s.name, points: 0, max: 0 })
    x.points += Number(s.points) || 0; x.max += s.max
  }
  return ['Reading', 'Listening', 'Vocabulary', 'Grammar'].map(n => sum[n]).filter(Boolean).map(s => ({ ...s, percent: Math.round((s.points / s.max) * 100) }))
}

// How firmly the words sit: new or forgotten, learning, known well. And the ones that go wrong most.
export function wordStats(cards) {
  const all = Object.entries(cards ?? {}).map(([id, c]) => ({ w: wordById(id), box: c.box ?? 0, ok: c.ok ?? 0, no: c.no ?? 0 })).filter(c => c.w)
  return {
    total: all.length,
    groups: [['New or forgotten', c => c.box <= 1], ['Learning', c => c.box === 2 || c.box === 3], ['Known well', c => c.box >= 4]].map(([name, is]) => ({ name, n: all.filter(is).length })),
    hard: all.filter(c => c.no > 0 && c.box < 4).sort((a, b) => b.no - a.no || a.box - b.box).slice(0, 12),
  }
}

// Weeks as columns, Monday first, ending with this week. Days to come are null.
export function calendar(l, weeks = 26, today = new Date()) {
  const monday = shift(today, -((today.getDay() + 6) % 7))
  const cells = Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => {
    const day = shift(monday, (w - weeks + 1) * 7 + d)
    return daysBetween(today, day) > 0 ? null : { day, points: pointsOn(l, dayKey(day)) }
  }))
  const top = Math.max(1, ...cells.flat().map(c => c?.points ?? 0))
  return cells.map(week => week.map(c => c && { ...c, step: c.points ? Math.max(1, Math.ceil((c.points / top) * 4)) : 0 }))
}

export const STATES = [['all', 'All'], ['waiting', 'To correct'], ['late', 'Late'], ['open', 'Open'], ['done', 'Done']]
export const inState = (t, state, today = new Date()) => state === 'all' || (state === 'late' ? isLate(t, undefined, today) : state === 'open' ? openTask(t) : taskState(t) === state)
export function filterTasks(tasks, { state = 'all', who = '', kind = '', q = '' }, nameOf = () => '', today = new Date()) {
  const word = q.trim().toLowerCase()
  return tasks.filter(t => inState(t, state, today) && (!who || t.user_id === who) && (!kind || t.kind === kind) && (!word || `${t.title} ${t.note} ${nameOf(t.user_id)}`.toLowerCase().includes(word)))
}

const SORT = {
  name: l => l.name.toLowerCase(), level: l => l.level, active: l => lastActive(l)?.getTime() ?? 0, week: l => l.week, streak: l => l.streak, words: l => l.words,
  score: l => average(l.tests.map(t => t.score).filter(Number.isFinite)) ?? -1,
}
export function sortLearners(list, by, down) {
  const key = SORT[by] ?? SORT.name
  return [...list].sort((a, b) => { const x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : a.name.localeCompare(b.name)) * (down ? -1 : 1) })
}

// For spreadsheets. A leading =, +, - or @ would be run as a formula there, so it gets a quote in front.
export const csv = rows => '\ufeff' + rows.map(r => r.map(v => {
  const s = typeof v === 'number' ? String(v) : String(v ?? '').replace(/^[=+\-@\t\r]/, "'$&")
  return /[",;\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}).join(',')).join('\r\n')
export const learnersCsv = (list, tasks) => csv([['Name', 'Email', 'Level', 'Last active', 'Points this week', 'Weekly goal', 'Points in total', 'Days in a row', 'Words', 'Tests passed', 'Tests taken', 'Average score', 'Open tasks'],
  ...list.map(l => [l.name, l.email, l.level, lastActive(l) ? dayKey(lastActive(l)) : '', l.week, l.goal ?? '', l.points, l.streak, l.words, l.passed, l.tests.length, average(l.tests.map(t => t.score).filter(Number.isFinite)) ?? '', tasks.filter(t => t.user_id === l.id && openTask(t)).length])])
export const tasksCsv = (tasks, nameOf) => csv([['Learner', 'Task', 'Kind', 'State', 'Given', 'Due', 'Done', 'Score', 'Result'],
  ...tasks.map(t => [nameOf(t.user_id), t.title, t.kind, taskState(t), t.created_at?.slice(0, 10), t.due, t.done_at?.slice(0, 10), t.score ?? '', t.rating ?? ''])])
