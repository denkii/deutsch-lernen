import test from 'node:test'
import assert from 'node:assert/strict'
import { learner } from '../js/overview.js'
import { summary, concerns, latest, skills, wordStats, calendar, filterTasks, inState, sortLearners, csv, learnersCsv, dailyTotals, lastActive, ago } from '../js/insights.js'
import { levels, wordsOf } from '../data/index.js'

const today = new Date(2026, 11, 18, 9) // a Friday
const at = (d, h = 10) => new Date(2026, 11, d, h).getTime()
const anna = learner({ id: 'a', email: 'anna@example.com', name: 'Anna', level: 'a2', saved_at: '2026-12-18T08:00:00Z', words: 5, week_points: 100, steps: {},
  days: { '2026-12-18': { x: 10 }, '2026-12-14': { x: 5 }, '2026-12-11': { x: 4 }, '2026-12-12': { x: 50 } }, tests: { a: { t: at(17), title: 'Eins', score: 40, passed: false }, b: { t: at(2), title: 'Alt', score: 80, passed: true } } }, today)
const ben = learner({ id: 'b', email: 'ben@example.com', name: null, level: null, saved_at: null, words: 0, steps: {}, days: {}, tests: {} }, today)
const task = p => ({ id: 't', user_id: 'a', kind: 'text', title: 'Brief', note: '', created_at: '2026-12-10T10:00:00Z', ...p })
const tasks = [task({ id: '1', due: '2026-12-17' }), task({ id: '2', user_id: 'b', due: '2026-12-18' }), task({ id: '3', handed_at: '2026-12-18T07:00:00Z' }), task({ id: '4', kind: 'lesson', title: 'Hallo', done_at: '2026-12-16T07:00:00Z' })]

test('the summary compares the same part of both weeks', () => {
  const s = summary([anna, ben], tasks, today)
  assert.equal(s.points, 15); assert.equal(s.before, 4) // Saturday's 50 points are not in it
  assert.deepEqual([s.active, s.people, s.open, s.late, s.waiting, s.score], [1, 2, 2, 1, 1, 60])
})
test('no tests give no average instead of 0 %', () => assert.equal(summary([ben], [], today).score, null))
test('concerns name what needs a look', () => {
  assert.deepEqual(concerns(anna, tasks, today), ['1 late task', 'Did not pass: Eins (40 %)', '85 points missing for the weekly goal'])
  assert.deepEqual(concerns(ben, [], today), ['Has not started yet'])
  assert.deepEqual(concerns({ ...anna, goal: null, tests: [] }, [], today), [])
  assert.deepEqual(concerns({ ...anna, goal: null, tests: [], days: { '2026-12-13': { x: 1 } } }, [], today), ['No practice for 5 days'])
})
test('last activity', () => {
  assert.equal(ago(lastActive(anna), today), 'Today'); assert.equal(ago(lastActive(ben), today), 'Never'); assert.equal(ago(new Date(2026, 11, 17), today), 'Yesterday')
  assert.equal(lastActive({ days: { broken: { x: 3 } } }), null)
})
test('daily totals add everybody up', () => {
  const d = dailyTotals([anna, anna, ben], 7, today)
  assert.equal(d.length, 7); assert.equal(d.at(-1).points, 20); assert.equal(d[0].points, 100)
})
test('news come newest first', () => assert.deepEqual(latest([anna, ben], tasks, 3).map(x => x.what), ['Brief', 'Eins', 'Hallo']))
test('skills add up the parts of all tests', () => {
  assert.deepEqual(skills([{ sections: [{ name: 'Grammar', points: 1, max: 4 }, { name: 'Reading', points: 2, max: 2 }] }, { sections: [{ name: 'Grammar', points: 3, max: 4 }] }, { sections: 'x' }, {}]).map(s => [s.name, s.percent]), [['Reading', 100], ['Grammar', 50]])
})
test('words are grouped, and the hardest are listed', () => {
  const [x, y, z] = wordsOf(levels[0].lessons[0])
  const s = wordStats({ [x.id]: { box: 0, no: 3 }, [y.id]: { box: 5, no: 4 }, [z.id]: { box: 2, no: 0 }, gone: { box: 1, no: 9 } })
  assert.equal(s.total, 3); assert.deepEqual(s.groups.map(g => g.n), [1, 1, 1]); assert.deepEqual(s.hard.map(c => c.w.id), [x.id])
  assert.equal(wordStats(undefined).total, 0)
})
test('the calendar starts on Mondays and stops today', () => {
  const c = calendar(anna, 3, today)
  assert.equal(c.length, 3); assert.equal(c[0][0].day.getDay(), 1); assert.equal(c[2][4].points, 10); assert.equal(c[2][5], null)
  assert.equal(c[1][5].step, 4); assert.equal(c[2][1].step, 0); assert.equal(c[2][0].step, 1)
})
test('tasks can be filtered and searched', () => {
  const ids = f => filterTasks(tasks, f, id => ({ a: 'Anna', b: 'Ben' })[id], today).map(t => t.id)
  assert.deepEqual(ids({}), ['1', '2', '3', '4']); assert.deepEqual(ids({ state: 'late' }), ['1']); assert.deepEqual(ids({ state: 'open' }), ['1', '2']); assert.deepEqual(ids({ state: 'waiting' }), ['3'])
  assert.deepEqual(ids({ who: 'b' }), ['2']); assert.deepEqual(ids({ kind: 'lesson' }), ['4']); assert.deepEqual(ids({ q: ' ben ' }), ['2']); assert.ok(inState(tasks[3], 'done', today))
})
test('learners sort both ways, without changing the list', () => {
  const list = [anna, ben]
  assert.deepEqual(sortLearners(list, 'week', true).map(l => l.id), ['a', 'b']); assert.deepEqual(sortLearners(list, 'score', false).map(l => l.id), ['b', 'a']); assert.equal(list[0], anna)
})
test('spreadsheets get quoted text and never a formula', () => {
  assert.equal(csv([['a,b', 'say "hi"', '=1+1', -5, null]]), '\ufeff"a,b","say ""hi""",\'=1+1,-5,')
  assert.equal(learnersCsv([anna], tasks).split('\r\n')[1], 'Anna,anna@example.com,A2,2026-12-18,15,100,69,1,5,1,2,60,1')
})
