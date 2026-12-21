// Giving a task, looking at one task and correcting it, and the word lists.
import { h, de, button, toast, date } from '../ui.js'
import { store } from '../store.js'
import { STEPS, levels } from '../../data/index.js'
import { allTasks, oneTask, addTasks, changeTask, deleteTask, reviewTask, mailTasks, allLists, saveList, deleteList } from '../admin.js'
import { taskState, taskTitle, stepsDone, parseList, listText, dueText, doneLate, RATINGS } from '../tasks.js'
import { dayKey } from '../state.js'
import { loaded, back, people } from './admin.js'
import { review } from './tasks.js'

const KINDS = [['text', 'Write a text, or anything else'], ['lesson', 'Do a lesson'], ['test', 'Take a test'], ['words', 'Practise words'], ['list', 'Learn a word list']]
const MAIL = {
  sent: 'The email is on its way.',
  not_configured: 'No email was sent, because sending is not switched on yet.',
  mail_failed: 'The email could not be sent. Open the task to try again.',
}
const mailText = code => MAIL[code] ?? 'No email was sent, because the server could not be reached. Open the task to try again.'
const option = (value, label, selected) => h('option', { value, selected }, label)
const failed = 'Not saved. Check the connection and try again.'
const dueInput = (value, min) => h('input', { type: 'date', name: 'due', value: value ?? '', min })
const noteInput = value => { const a = h('textarea', { name: 'note', rows: '4', maxlength: '2000' }); a.value = value ?? ''; return a }

export function newTaskView(userId) {
  return h('div', {}, back(userId ? `#/admin/person/${userId}` : '#/admin', userId ? 'Learner' : 'Admin area'), h('h1', {}, 'Give a task'),
    loaded(() => Promise.all([people(), allLists()]), ([list, lists]) => form(list, lists, userId)))
}

function form(list, lists, userId) {
  const others = list.filter(l => l.id !== store.user.id)
  const status = h('p', { role: 'status' })
  const send = h('button', { class: 'btn' }, 'Give task and send email')
  const what = h('div', { class: 'form' })
  const parts = {
    text: () => h('label', {}, 'What should they do?', h('input', { name: 'title', required: true, maxlength: '160', placeholder: 'Write 5 sentences about your weekend' })),
    lesson: () => h('label', {}, 'Lesson', h('select', { name: 'ref' }, levels.map(l => h('optgroup', { label: l.name }, l.lessons.map(x => option(x.id, `${x.title} (${x.en})`)))))),
    test: () => h('label', {}, 'Test', h('select', { name: 'ref' }, h('optgroup', { label: 'Level tests' }, levels.map(l => option(l.id, taskTitle('test', l.id)))), levels.map(l => h('optgroup', { label: `Lesson tests ${l.name}` }, l.lessons.map(x => option(x.id, x.title)))))),
    words: () => h('label', {}, 'How many different words', h('select', { name: 'ref' }, ['10', '20', '30', '50'].map(n => option(n, `${n} words`)))),
    list: () => lists.length ? h('label', {}, 'Word list', h('select', { name: 'list' }, lists.map(l => option(l.id, `${l.title} (${l.words.length} words)`)))) : h('p', {}, 'There is no word list yet. ', h('a', { href: '#/admin/list/new' }, 'Make the first one')),
  }
  const kind = h('select', { name: 'kind', onchange: () => show() }, KINDS.map(([v, t]) => option(v, t)))
  const show = () => { what.replaceChildren(parts[kind.value]()); send.disabled = kind.value === 'list' && !lists.length }
  show()

  const submit = async e => {
    e.preventDefault()
    const d = new FormData(e.target), k = d.get('kind'), ref = d.get('ref'), who = d.get('who')
    let chosen = who === 'all' ? others : list.filter(l => l.id === who)
    const finished = k === 'lesson' ? chosen.filter(l => stepsDone(l.steps, ref) === STEPS.length) : []
    chosen = chosen.filter(l => !finished.includes(l))
    const skipped = finished.length ? `${finished.map(l => l.name).join(', ')} already finished this lesson. ` : ''
    if (!chosen.length) { status.textContent = `${skipped}Choose another lesson, or give its test.`; return }
    const title = k === 'text' ? String(d.get('title')).trim() : taskTitle(k, ref, lists.find(l => l.id === d.get('list')))
    if (!title) { status.textContent = 'Write what the task is.'; return }
    const base = { kind: k, title, note: String(d.get('note')).trim(), due: d.get('due') || null, ref: ['lesson', 'test', 'words'].includes(k) ? ref : null, list_id: k === 'list' ? d.get('list') : null }
    send.disabled = true; status.textContent = 'Saving …'
    let ids
    try { ids = await addTasks(chosen.map(l => ({ ...base, user_id: l.id }))) } catch (err) { console.warn('task', err); send.disabled = false; status.textContent = failed; return }
    status.textContent = 'Sending the email …'
    const code = await mailTasks(ids).catch(() => 'offline')
    e.target.replaceWith(h('div', { class: 'panel', role: 'status' }, h('h2', {}, 'Task given'), h('p', {}, h('strong', {}, title)), h('p', {}, `For ${chosen.map(l => l.name).join(', ')}. ${skipped}`), h('p', {}, mailText(code)),
      h('div', { class: 'row' }, h('a', { class: 'btn', href: '#/admin' }, 'Back to the admin area'))))
  }
  return h('form', { class: 'panel form', onsubmit: submit },
    h('label', {}, 'For', h('select', { name: 'who' }, others.length > 1 && option('all', `Everyone (${others.length} people)`), others.map(l => option(l.id, l.name, l.id === userId)), list.filter(l => l.id === store.user.id).map(l => option(l.id, `${l.name} (you)`, l.id === userId)))),
    h('label', {}, 'Task', kind), what,
    h('label', {}, 'Finish by (optional)', dueInput('', dayKey())), h('label', {}, 'Message (optional)', noteInput()), send, status)
}

export function checkView(id) {
  return h('div', {}, back('#/admin', 'Admin area'), loaded(() => Promise.all([oneTask(id), people()]), ([t, list], reload) => {
    if (!t) return h('div', { class: 'panel' }, h('h1', {}, 'This task no longer exists'))
    const who = list.find(l => l.id === t.user_id), state = taskState(t)
    const status = h('p', { role: 'status' })
    const doing = { open: t.due ? dueText(t.due) : 'Open', waiting: `Handed in on ${date(t.handed_at)}`, again: 'Sent back, waiting for a new version', done: `Done on ${date(t.done_at)}${doneLate(t) ? ', late' : ''}${t.score != null ? ` with ${t.score} %` : ''}` }[state]
    const mail = button(t.mailed_at ? 'Send email again' : 'Send email', async () => {
      mail.disabled = true; status.textContent = 'Sending …'
      const code = await mailTasks([id]).catch(() => 'offline')
      mail.disabled = false; status.textContent = mailText(code)
    }, 'btn quiet')
    const edit = h('form', { class: 'panel form', onsubmit: async e => {
      e.preventDefault(); const d = new FormData(e.target)
      try { await changeTask(id, { title: d.has('title') ? String(d.get('title')).trim() : t.title, note: String(d.get('note')).trim(), due: d.get('due') || null }); toast('Task changed'); reload() } catch { toast(failed) }
    } }, h('h2', {}, 'Change the task'), t.kind === 'text' && h('label', {}, 'Task', h('input', { name: 'title', required: true, maxlength: '160', value: t.title })),
    h('label', {}, 'Finish by (optional)', dueInput(t.due)), h('label', {}, 'Message (optional)', noteInput(t.note)), h('button', { class: 'btn quiet' }, 'Save changes'))
    const remove = button('Delete task', async () => {
      if (!confirm(`Delete "${t.title}" for ${who?.name ?? 'this learner'}?${t.answer ? ' The text handed in is deleted too.' : ''} This cannot be undone.`)) return
      try { await deleteTask(id); toast('Task deleted'); location.hash = '#/admin' } catch { toast('Not deleted. Check the connection and try again.') }
    }, 'btn quiet')
    return [h('h1', {}, t.title), h('p', { class: 'muted' }, `${who?.name ?? 'Unknown'}. ${doing}`), t.note && h('p', { class: 'own note-in' }, t.note),
      t.answer && (state === 'waiting' ? correct(t, reload) : [h('h2', {}, 'Text handed in'), de(t.answer, 'p', 'own'), review(t)]),
      ['open', 'again'].includes(state) && [h('p', { class: 'muted' }, t.mailed_at ? `Email sent on ${date(t.mailed_at)}` : 'No email sent yet'), h('div', { class: 'row' }, mail), status, edit],
      h('div', { class: 'row' }, remove)]
  }))
}

function correct(t, reload) {
  const status = h('p', { role: 'status' })
  const text = h('textarea', { name: 'corrected', rows: '10', lang: 'de', maxlength: '8000' }); text.value = t.answer
  const comment = noteInput(t.comment)
  const send = h('button', { class: 'btn' }, 'Send correction')
  return h('form', { class: 'panel form', onsubmit: async e => {
    e.preventDefault(); send.disabled = true; status.textContent = 'Sending …'
    const fixed = text.value.trim() === t.answer.trim() ? '' : text.value
    try { await reviewTask(t.id, { corrected: fixed, comment: comment.value, rating: new FormData(e.target).get('rating') }); toast('Correction sent'); reload() } catch (err) { console.warn('review', err); send.disabled = false; status.textContent = failed }
  } }, h('h2', {}, 'Correct the text'), h('details', {}, h('summary', {}, 'Show the original'), de(t.answer, 'p', 'own')),
  h('label', {}, 'Correct it right here. Every word you change is marked for the learner.', text), h('label', {}, 'Comment (optional)', comment),
  h('fieldset', {}, h('legend', {}, 'Result'), Object.entries({ ...RATINGS, again: 'Send back for another try' }).map(([v, label]) => h('label', {}, h('input', { type: 'radio', name: 'rating', value: v, required: true }), label))), send, status)
}

export function listsView() {
  return h('div', {}, back('#/admin', 'Admin area'), h('h1', {}, 'Word lists'), h('p', {}, 'Make your own vocabulary and give it as a task. Practised words join the word trainer.'),
    h('div', { class: 'row' }, h('a', { class: 'btn', href: '#/admin/list/new' }, 'New word list')),
    loaded(allLists, lists => lists.length ? h('ul', { class: 'list' }, lists.map(l => h('li', {}, h('a', { href: `#/admin/list/${l.id}` }, h('span', { class: 'stop-text' }, h('strong', {}, l.title), h('span', {}, `${l.words.length} ${l.words.length === 1 ? 'word' : 'words'}`)), h('span', { class: 'score' }, 'Edit'))))) : h('p', { class: 'muted' }, 'No word lists yet.')))
}

export function listEditView(id) {
  const isNew = id === 'new'
  return h('div', {}, back('#/admin/lists', 'Word lists'), h('h1', {}, isNew ? 'New word list' : 'Edit word list'), loaded(() => Promise.all([allLists(), allTasks()]), ([lists, tasks]) => {
    const l = isNew ? null : lists.find(x => x.id === id)
    if (!isNew && !l) return h('p', {}, 'This list no longer exists.')
    const status = h('p', { role: 'status' })
    const words = h('textarea', { name: 'words', rows: '12', required: true, spellcheck: 'false', placeholder: 'der Hund, -e | dog | Der Hund ist groß.\nlaufen | to run' })
    words.value = l ? listText(l.words) : ''
    const save = h('button', { class: 'btn' }, 'Save list')
    const used = l ? tasks.filter(t => t.list_id === l.id).length : 0
    return [h('form', { class: 'panel form', onsubmit: async e => {
      e.preventDefault()
      const { words: found, bad } = parseList(words.value)
      if (bad.length) { status.textContent = `The English meaning is missing here: ${bad.slice(0, 3).join('; ')}`; return }
      if (!found.length || found.length > 200) { status.textContent = found.length ? 'A list can have up to 200 words.' : 'Write at least one word.'; return }
      save.disabled = true
      try { await saveList(l?.id, { title: String(new FormData(e.target).get('title')).trim(), words: found }); toast(`Saved ${found.length} ${found.length === 1 ? 'word' : 'words'}`); location.hash = '#/admin/lists' } catch (err) { console.warn('list', err); save.disabled = false; status.textContent = failed }
    } }, h('label', {}, 'Name', h('input', { name: 'title', required: true, maxlength: '80', value: l?.title ?? '' })),
    h('label', {}, 'Words, one per line: German | English | example', words),
    h('p', { class: 'muted' }, 'Write nouns with der, die or das. The plural after a comma and the example are optional. Instead of | you can also type =.'), save, status),
    l && h('div', { class: 'row' }, button('Delete list', async () => {
      if (!confirm(`Delete "${l.title}"? Its words leave the word trainer${used ? `, and ${used} ${used === 1 ? 'task' : 'tasks'} with it ${used === 1 ? 'is' : 'are'} deleted` : ''}. This cannot be undone.`)) return
      try { await deleteList(l.id); toast('List deleted'); location.hash = '#/admin/lists' } catch { toast('Not deleted. Check the connection and try again.') }
    }, 'btn quiet'))]
  }))
}
