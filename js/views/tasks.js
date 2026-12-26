// The learner's side of tasks: on the home page, as a list, and one written task to hand in.
import { lang } from '../lang.js'
import { langOf } from '../script.js'
import { h, de, button, icon, bar, toast, date } from '../ui.js'
import { store, setNote, handIn, handInVoice, loadWork } from '../store.js'
import { upload } from '../voice.js'
import { recorder, player } from './speak.js'
import { voicePlayer } from './own.js'
import { taskState, progressOf, dueText, isLate, taskHref, weekPoints, byHand, RATINGS } from '../tasks.js'
import { diffWords } from '../check.js'

const WEEK = 7 * 86400000
const stateOf = t => taskState(t, store.state, store.work.lists)
const progress = t => progressOf(t, store.state, store.work.lists)

function row(t) {
  const state = stateOf(t), p = progress(t), late = isLate(t, store.state, new Date(), store.work.lists)
  const open = state === 'open' || state === 'again'
  const under = open ? [dueText(t.due), !byHand(t) && p.max > 1 && p.n > 0 && `${p.n} of ${p.max} done`].filter(Boolean).join(', ') : ''
  const right = { open: p.n && p.max > 1 ? 'Continue' : 'Start', again: 'Try again', waiting: 'Handed in', done: byHand(t) ? RATINGS[t.rating] : `${t.score ?? p.score ?? ''}` ? `${t.score ?? p.score} %` : 'Done' }[state]
  return h('li', {}, h('a', { href: state === 'done' && !byHand(t) ? `#/task/${t.id}` : taskHref(t, store.state) }, h('span', { class: 'stop-text' }, h('strong', {}, t.title), t.note && open && h('span', { class: 'own' }, t.note), under && h('span', { class: late ? 'late' : '' }, under)), h('span', { class: state === 'done' ? 'score ok' : 'score' }, right)))
}

// Open tasks, soonest first, and texts that came back this week.
export function myTasks() {
  const all = store.work.tasks
  if (!all.length) return null
  const open = all.filter(t => ['open', 'again'].includes(stateOf(t))).sort((a, b) => (a.due ?? '9').localeCompare(b.due ?? '9') || a.created_at.localeCompare(b.created_at))
  const back = all.filter(t => byHand(t) && stateOf(t) === 'done' && Date.now() - Date.parse(t.reviewed_at) < WEEK)
  return h('div', { class: 'mine' }, h('h2', {}, 'Your tasks'),
    open.length + back.length ? h('ul', { class: 'list' }, [...open, ...back].map(row)) : h('p', {}, 'All done. ', de('Super!')),
    h('p', {}, h('a', { href: '#/tasks' }, 'See all tasks')))
}

export function weekGoal() {
  const goal = store.work.goal ?? store.state.profile.goal * 5
  const n = weekPoints(store.state)
  return h('div', { class: 'goal' }, h('p', {}, h('strong', {}, `${n} of ${goal}`), ' points this week'), bar(n, goal, 'Points this week'), n >= goal && h('p', { class: 'muted' }, 'Goal reached. ', de('Weiter so!')))
}

export function tasksView() {
  const groups = [['To do', ['open', 'again']], ['Handed in', ['waiting']], ['Done', ['done']]]
  const lists = groups.map(([name, states]) => [name, store.work.tasks.filter(t => states.includes(stateOf(t)))]).filter(([, l]) => l.length)
  return h('div', {}, h('a', { class: 'back', href: '#/' }, icon('back'), 'Home'), h('h1', {}, 'My tasks'),
    lists.length ? lists.map(([name, l]) => [h('h2', {}, name), h('ul', { class: 'list' }, l.map(row))]) : h('p', {}, store.user ? 'You have no tasks yet.' : 'Sign in to see your tasks.'))
}

// The corrected text, with every changed word marked.
export const correction = (before, after) => {
  const marks = diffWords(before, after, true)
  let i = 0
  return h('p', { class: 'own', lang: langOf(after) }, after.split(/(\s+)/).filter(Boolean).map(part => (/^\s+$/.test(part) || marks[i++].ok ? part : h('mark', {}, part))))
}
export const review = t => t.reviewed_at && (t.corrected || t.comment || t.rating) ? h('section', { class: 'panel' }, h('h2', {}, t.rating ? RATINGS[t.rating] : 'Last comment'),
  t.comment && h('p', { class: 'own' }, t.comment),
  t.corrected && [h('h3', {}, 'Corrected text'), correction(t.answer ?? '', t.corrected), h('p', { class: 'muted' }, 'Marked words were changed.')]) : null

function voiceTask(t, state) {
  const mine = t.audio && [h('h2', {}, state === 'waiting' ? 'What you handed in' : 'Your recording'), voicePlayer(t.audio, 'recordings', 'What you handed in')]
  if (state === 'done') return [review(t), mine]
  const status = h('p', { role: 'status' }), heard = h('div', {})
  let ready = null
  const send = button(t.audio ? 'Hand in again' : 'Hand in', async () => {
    send.disabled = true; status.textContent = 'Sending …'
    try { await handInVoice(t.id, await upload('recordings', store.user.id, t.id, ready)); toast('Handed in'); location.hash = '#/' } catch (e) {
      console.warn('hand in', e?.message); send.disabled = false
      status.textContent = e?.message === 'refused' ? 'This recording has already been looked at. Reload the page to see it.' : 'Not handed in, because the server could not be reached. Stay on this page and try again.'
    }
  })
  send.disabled = true
  return [review(t), state === 'waiting' && h('p', {}, `Handed in on ${date(t.handed_at)}. You can still replace it until somebody has listened to it.`), mine,
    h('div', { class: 'panel' }, h('p', {}, 'Record yourself, up to three minutes. Listen to it before you hand it in; you can record again as often as you like.'), recorder(r => { ready = r; send.disabled = false; heard.replaceChildren(player(r.url)) }, { max: 180 }), heard,
      h('p', { class: 'muted' }, 'When you hand this in, the people who run this site can listen to it. They may let the speech service Groq turn it into text. Recordings that you do not hand in stay on this device.'), send, status)]
}

export function taskView(id) {
  const top = [h('a', { class: 'back', href: '#/' }, icon('back'), 'Home')]
  const plain = (title, ...rest) => h('div', {}, top, h('div', { class: 'panel' }, h('h1', {}, title), ...rest))
  if (!store.user) return plain('Sign in to see your task', h('p', {}, 'Afterwards it is waiting at the top of your start page.'), h('a', { class: 'btn', href: '#/account' }, 'Sign in'))
  const t = store.work.tasks.find(x => x.id === id)
  if (!t) return { no: () => plain('Loading …'), error: () => plain('The task could not be loaded', h('p', {}, 'Check the connection and try again.'), button('Try again', loadWork)), yes: () => plain('This task no longer exists', h('a', { class: 'btn', href: '#/tasks' }, 'See all tasks')) }[store.work.loaded]()

  const state = stateOf(t), p = progress(t)
  const head = [h('h1', {}, t.title), t.due && ['open', 'again'].includes(state) && h('p', { class: isLate(t, store.state) ? 'late' : 'muted' }, dueText(t.due)), t.note && h('p', { class: 'own note-in' }, t.note)]
  if (t.kind === 'voice') return h('div', {}, top, head, voiceTask(t, state))
  if (t.kind !== 'text') return h('div', {}, top, head, h('div', { class: 'panel' },
    state === 'done' ? h('p', {}, `Done${t.done_at ? ` on ${date(t.done_at)}` : ''}${t.score != null ? ` with ${t.score} %` : ''}. `, (t.score ?? 100) >= 60 && de('Super!')) : p.max > 1 && [h('p', {}, `${p.n} of ${p.max} done`), bar(p.n, p.max, 'Task')],
    h('a', { class: state === 'done' ? 'btn quiet' : 'btn', href: taskHref(t, store.state) }, state === 'done' ? 'Practise again' : p.n ? 'Continue' : 'Start')))

  if (state === 'done') return h('div', {}, top, head, review(t), h('h2', {}, 'Your text'), de(t.answer, 'p', 'own'))
  const key = `task/${id}`, status = h('p', { role: 'status' })
  const area = h('textarea', { rows: '10', lang: lang(), maxlength: '6000', spellcheck: 'true', 'aria-label': 'Your text', oninput: () => { ready(); clearTimeout(timer); timer = setTimeout(keep, 600) }, onblur: () => keep() })
  let timer
  const keep = () => { clearTimeout(timer); if (area.value !== (store.state.notes[key]?.text ?? t.answer ?? '')) setNote(key, area.value) }
  area.value = store.state.notes[key]?.text ?? t.answer ?? ''
  const send = button(t.answer ? 'Hand in again' : 'Hand in', async () => {
    keep(); send.disabled = true; status.textContent = 'Sending …'
    try { await handIn(id, area.value.trim()); toast('Handed in'); location.hash = '#/' } catch (e) {
      console.warn('hand in', e?.message); ready()
      status.textContent = e?.message === 'refused' ? 'This text has already been corrected. Reload the page to see it.' : 'Not handed in, because the server could not be reached. Your text is saved here; try again later.'
    }
  })
  const ready = () => { send.disabled = !area.value.trim() }
  ready()
  return h('div', {}, top, head, review(t), state === 'waiting' && h('p', {}, `Handed in on ${date(t.handed_at)}. You can still change it until it is corrected.`),
    h('div', { class: 'panel' }, area, h('p', { class: 'muted' }, 'When you hand this in, the person who gave you the task can read it. They may let the AI tutor suggest corrections. Your other texts and notes stay private.'), send, status))
}
