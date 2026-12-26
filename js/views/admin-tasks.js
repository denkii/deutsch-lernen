// Giving a task, the list of all tasks, looking at one and correcting it, and the word lists.
import { h, de, button, icon, toast, date } from '../ui.js'
import { store } from '../store.js'
import { STEPS, allLevels as levels } from '../../data/index.js'
import { levelLabel } from '../lang.js'
import { langOf } from '../script.js'
import { allOwn, allTasks, oneTask, addTasks, changeTask, deleteTasks, reviewTask, mailTasks, allLists, saveList, deleteList } from '../admin.js'
import { taskState, taskTitle, stepsDone, parseList, listText, dueText, doneLate, RATINGS } from '../tasks.js'
import { removeFiles, removeRecordings, voiceUrls } from '../voice.js'
import { hear, WHY_NOT } from '../record.js'
import { voicePlayer } from './own.js'
import { voiceBox } from './admin-own.js'
import { dayKey } from '../state.js'
import { STATES, inState, filterTasks, tasksCsv } from '../insights.js'
import { ask, splitCorrection, WHY } from '../tutor.js'
import { admin, head, loaded, back, people, everything, taskRow, saveCsv } from './admin.js'
import { review } from './tasks.js'

const KINDS = [['text', 'Write a text, or anything else'], ['voice', 'Record themselves speaking'], ['lesson', 'Do a lesson'], ['test', 'Take a test'], ['words', 'Practise words'], ['list', 'Learn a word list'], ['own', 'Do one of your own lessons']]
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
  return admin('Tasks', back(userId ? `#/admin/person/${userId}` : '#/admin/tasks', userId ? 'Learner' : 'Tasks'), h('h1', {}, 'Give a task'),
    loaded('new', () => Promise.all([people(), allLists(), allOwn()]), ([list, lists, own]) => form(list, lists, own, userId)))
}
// The same task once more, for the same person or others.
export function copyTaskView(id) {
  return admin('Tasks', back(`#/admin/task/${id}`, 'Task'), h('h1', {}, 'Give this task again'),
    loaded(`copy/${id}`, () => Promise.all([people(), allLists(), allOwn(), oneTask(id)]), ([list, lists, own, t]) => (t ? form(list, lists, own, t.user_id, t) : h('p', {}, 'This task no longer exists.'))))
}

function form(list, lists, allLessons, userId, old) {
  const own = allLessons.filter(l => l.published)
  const others = list.filter(l => l.id !== store.user.id)
  const status = h('p', { role: 'status' })
  const send = h('button', { class: 'btn' }, 'Give task and send email')
  const what = h('div', { class: 'form' })
  const parts = {
    text: () => h('label', {}, 'What should they do?', h('input', { name: 'title', required: true, maxlength: '160', placeholder: 'Write 5 sentences about your weekend', value: old?.kind === 'text' ? old.title : '' })),
    voice: () => h('label', {}, 'What should they say?', h('input', { name: 'title', required: true, maxlength: '160', placeholder: 'Tell me about your day in five sentences', value: old?.kind === 'voice' ? old.title : '' })),
    own: () => own.length ? h('label', {}, 'Lesson', h('select', { name: 'own' }, own.map(l => option(l.id, l.title, l.id === old?.own_id)))) : h('p', {}, 'You have no visible lesson yet. ', h('a', { href: '#/admin/own/new' }, 'Write the first one')),
    lesson: () => h('label', {}, 'Lesson', h('select', { name: 'ref' }, levels.map(l => h('optgroup', { label: levelLabel(l) }, l.lessons.map(x => option(x.id, `${x.title} (${x.en})`, x.id === old?.ref)))))),
    test: () => h('label', {}, 'Test', h('select', { name: 'ref' }, h('optgroup', { label: 'Level tests' }, levels.map(l => option(l.id, taskTitle('test', l.id), l.id === old?.ref))), levels.map(l => h('optgroup', { label: `Lesson tests ${levelLabel(l)}` }, l.lessons.map(x => option(x.id, x.title, x.id === old?.ref)))))),
    words: () => h('label', {}, 'How many different words', h('select', { name: 'ref' }, ['10', '20', '30', '50'].map(n => option(n, `${n} words`, n === old?.ref)))),
    list: () => lists.length ? h('label', {}, 'Word list', h('select', { name: 'list' }, lists.map(l => option(l.id, `${l.title} (${l.words.length} words)`, l.id === old?.list_id)))) : h('p', {}, 'There is no word list yet. ', h('a', { href: '#/admin/list/new' }, 'Make the first one')),
  }
  const kind = h('select', { name: 'kind', onchange: () => show() }, KINDS.map(([v, t]) => option(v, t, v === old?.kind)))
  const show = () => { what.replaceChildren(parts[kind.value]()); send.disabled = (kind.value === 'list' && !lists.length) || (kind.value === 'own' && !own.length) }
  show()

  const names = [...others, ...list.filter(l => l.id === store.user.id)]
  const boxes = names.map(l => h('input', { type: 'checkbox', name: 'who', value: l.id, checked: l.id === userId || (!userId && others.length === 1 && l === others[0]) }))
  const all = h('input', { type: 'checkbox', onchange: () => boxes.forEach((b, i) => { b.checked = all.checked && names[i].id !== store.user.id }) })
  const submit = async e => {
    e.preventDefault()
    const d = new FormData(e.target), k = d.get('kind'), ref = d.get('ref'), who = d.getAll('who')
    let chosen = list.filter(l => who.includes(l.id))
    if (!chosen.length) { status.textContent = 'Choose who the task is for.'; boxes[0]?.focus(); return }
    const finished = k === 'lesson' ? chosen.filter(l => stepsDone(l.steps, ref) === STEPS.length) : []
    chosen = chosen.filter(l => !finished.includes(l))
    const skipped = finished.length ? `${finished.map(l => l.name).join(', ')} already finished this lesson. ` : ''
    if (!chosen.length) { status.textContent = `${skipped}Choose another lesson, or give its test.`; return }
    const lesson = own.find(l => l.id === d.get('own'))
    if (lesson?.user_id && chosen.some(l => l.id !== lesson.user_id)) { status.textContent = 'This lesson is only visible to one learner. Open it and change “For” to “Everybody” first.'; return }
    const title = ['text', 'voice'].includes(k) ? String(d.get('title')).trim() : taskTitle(k, ref, lesson ?? lists.find(l => l.id === d.get('list')))
    if (!title) { status.textContent = 'Write what the task is.'; return }
    const base = { kind: k, title, note: String(d.get('note')).trim(), due: d.get('due') || null, ref: ['lesson', 'test', 'words'].includes(k) ? ref : null, list_id: k === 'list' ? d.get('list') : null, own_id: lesson?.id ?? null }
    send.disabled = true; status.textContent = 'Saving …'
    let ids
    try { ids = await addTasks(chosen.map(l => ({ ...base, user_id: l.id }))) } catch (err) { console.warn('task', err); send.disabled = false; status.textContent = failed; return }
    status.textContent = 'Sending the email …'
    const code = await mailTasks(ids).catch(() => 'offline')
    e.target.replaceWith(h('div', { class: 'panel', role: 'status' }, h('h2', {}, 'Task given'), h('p', {}, h('strong', {}, title)), h('p', {}, `For ${chosen.map(l => l.name).join(', ')}. ${skipped}`), h('p', {}, mailText(code)),
      h('div', { class: 'row' }, h('a', { class: 'btn', href: '#/admin/tasks' }, 'See all tasks'), h('a', { class: 'btn quiet', href: '#/admin' }, 'Overview'))))
  }
  return h('form', { class: 'panel form', onsubmit: submit },
    h('fieldset', {}, h('legend', {}, 'For'), others.length > 1 && h('label', {}, all, `Everyone (${others.length} people)`), names.map((l, i) => h('label', {}, boxes[i], l.id === store.user.id ? `${l.name} (you)` : l.name))),
    h('label', {}, 'Task', kind), what,
    h('label', {}, 'Finish by (optional)', dueInput('', dayKey())), h('label', {}, 'Message (optional)', noteInput(old?.note)), send, status)
}

const KIND_NAMES = { text: 'Texts', voice: 'Recordings', lesson: 'Lessons', test: 'Tests', words: 'Word practice', list: 'Word lists', own: 'Own lessons' }
const filter = { who: '', kind: '', q: '' }
export function tasksListView(state = 'all') {
  if (!STATES.some(([s]) => s === state)) return null
  return admin('Tasks', head('Tasks', h('a', { class: 'btn', href: '#/admin/new' }, 'Give a task')), loaded('all', everything, ([list, tasks], reload) => {
    const nameOf = id => list.find(l => l.id === id)?.name ?? 'Unknown', chosen = new Set()
    const rows = h('div'), bulk = h('div', { class: 'bulk', role: 'region', 'aria-label': 'Chosen tasks' }), status = h('p', { role: 'status' })
    let shown = []
    const act = () => {
      const picked = shown.filter(t => chosen.has(t.id)), open = picked.filter(t => ['open', 'again'].includes(taskState(t)))
      bulk.hidden = !picked.length
      const remind = button(`Send ${open.length} ${open.length === 1 ? 'reminder' : 'reminders'}`, async () => {
        remind.disabled = true; status.textContent = 'Sending …'
        const code = await mailTasks(open.map(t => t.id).slice(0, 50), true).catch(() => 'offline')
        status.textContent = code === 'sent' ? `${open.length === 1 ? 'The reminder is' : 'The reminders are'} on the way.` : mailText(code); remind.disabled = false
      })
      const remove = button('Delete', async () => {
        const texts = picked.filter(t => t.answer || t.audio).length
        if (!confirm(`Delete ${picked.length} ${picked.length === 1 ? 'task' : 'tasks'}?${texts ? ` What was handed in for ${texts === 1 ? 'one of them' : `${texts} of them`} is deleted too.` : ''} This cannot be undone.`)) return
        try { await deleteTasks(picked.map(t => t.id)); await removeRecordings(picked); toast('Deleted'); reload() } catch { toast('Not deleted. Check the connection and try again.') }
      }, 'btn quiet')
      bulk.replaceChildren(...[h('strong', {}, `${picked.length} chosen`), open.length > 0 && remind, remove].filter(Boolean))
    }
    const draw = () => {
      shown = filterTasks(tasks, { state, ...filter }, nameOf)
      rows.replaceChildren(shown.length ? h('ul', { class: 'list' }, shown.slice(0, 200).map(t => taskRow(t, nameOf(t.user_id), h('input', { type: 'checkbox', 'aria-label': `Choose ${t.title}, ${nameOf(t.user_id)}`, checked: chosen.has(t.id), onchange: e => { if (e.target.checked) chosen.add(t.id); else chosen.delete(t.id); act() } }))))
        : h('p', { class: 'panel' }, tasks.length ? 'No task fits.' : 'No tasks yet. Give the first one.'))
      act()
    }
    const set = key => e => { filter[key] = e.target.value; draw() }
    draw()
    return [h('nav', { class: 'steps', 'aria-label': 'Which tasks' }, STATES.map(([s, name]) => h('a', { href: s === 'all' ? '#/admin/tasks' : `#/admin/tasks/${s}`, 'aria-current': s === state ? 'page' : undefined }, `${name} (${tasks.filter(t => inState(t, s)).length})`))),
      h('div', { class: 'filters' }, h('input', { type: 'search', 'aria-label': 'Search tasks', placeholder: 'Search tasks', value: filter.q, oninput: set('q') }),
        h('select', { 'aria-label': 'Learner', onchange: set('who') }, option('', 'All learners'), list.map(l => option(l.id, l.name, l.id === filter.who))),
        h('select', { 'aria-label': 'Kind of task', onchange: set('kind') }, option('', 'All kinds'), Object.entries(KIND_NAMES).map(([k, n]) => option(k, n, k === filter.kind))),
        button('Save as a spreadsheet', () => saveCsv('tasks.csv', tasksCsv(shown, nameOf)), 'btn quiet')),
      bulk, status, rows]
  }))
}

export function checkView(id) {
  return admin('Tasks', back('#/admin/tasks', 'Tasks'), loaded(`task/${id}`, () => Promise.all([oneTask(id), people()]), ([t, list], reload) => {
    if (!t) return h('div', { class: 'panel' }, h('h1', {}, 'This task no longer exists'))
    const who = list.find(l => l.id === t.user_id), state = taskState(t)
    const status = h('p', { role: 'status' })
    const doing = { open: t.due ? dueText(t.due) : 'Open', waiting: `Handed in on ${date(t.handed_at)}`, again: 'Sent back, waiting for a new version', done: `Done on ${date(t.done_at)}${doneLate(t) ? ', late' : ''}${t.score != null ? ` with ${t.score} %` : ''}` }[state]
    const mail = button(t.mailed_at ? 'Send a reminder' : 'Send email', async () => {
      mail.disabled = true; status.textContent = 'Sending …'
      const code = await mailTasks([id], !!t.mailed_at).catch(() => 'offline')
      mail.disabled = false; status.textContent = mailText(code)
    }, 'btn quiet')
    const edit = h('form', { class: 'panel form', onsubmit: async e => {
      e.preventDefault(); const d = new FormData(e.target)
      try { await changeTask(id, { title: d.has('title') ? String(d.get('title')).trim() : t.title, note: String(d.get('note')).trim(), due: d.get('due') || null }); toast('Task changed'); reload() } catch { toast(failed) }
    } }, h('h2', {}, 'Change the task'), ['text', 'voice'].includes(t.kind) && h('label', {}, 'Task', h('input', { name: 'title', required: true, maxlength: '160', value: t.title })),
    h('label', {}, 'Finish by (optional)', dueInput(t.due)), h('label', {}, 'Message (optional)', noteInput(t.note)), h('button', { class: 'btn quiet' }, 'Save changes'))
    const remove = button('Delete task', async () => {
      if (!confirm(`Delete "${t.title}" for ${who?.name ?? 'this learner'}?${t.answer ? ' The text handed in is deleted too.' : t.audio ? ' The recording is deleted too.' : ''} This cannot be undone.`)) return
      try { await deleteTasks([id]); await removeRecordings([t]); toast('Task deleted'); location.hash = '#/admin/tasks' } catch { toast('Not deleted. Check the connection and try again.') }
    }, 'btn quiet')
    return [h('h1', {}, t.title), h('p', { class: 'muted' }, who ? h('a', { href: `#/admin/person/${who.id}` }, who.name) : 'Unknown', `. ${doing}`), t.note && h('p', { class: 'own note-in' }, t.note),
      t.audio && [h('h2', {}, 'Recording'), voicePlayer(t.audio, 'recordings', 'Recording'), transcript(t), state === 'waiting' ? judge(t, reload) : review(t)],
      t.answer && (state === 'waiting' ? correct(t, reload, who?.level) : [h('h2', {}, 'Text handed in'), de(t.answer, 'p', 'own'), review(t)]),
      ['open', 'again'].includes(state) && [h('p', { class: 'muted' }, t.mailed_at ? `Email sent on ${date(t.mailed_at)}` : 'No email sent yet'), h('div', { class: 'row' }, mail), status, edit],
      h('div', { class: 'row' }, h('a', { class: 'btn quiet', href: `#/admin/copy/${id}` }, 'Give this task again'), remove)]
  }))
}

// Lets the speech service write down what was said.
function transcript(t) {
  const box = h('div', { 'aria-live': 'polite' })
  const go = button('Turn it into text', async () => {
    go.disabled = true; box.replaceChildren(h('p', { class: 'muted' }, 'Listening …'))
    const r = await voiceUrls([t.audio], 'recordings').then(async ([url]) => { const blob = await (await fetch(url)).blob(); return hear({ blob, type: blob.type.split(';')[0] }) }).catch(() => ({ code: 'offline' }))
    go.disabled = false
    box.replaceChildren(r.text ? de(r.text, 'p', 'own') : h('p', {}, r.code ? WHY_NOT[r.code] ?? WHY_NOT.busy : 'Nothing was understood.'))
  }, 'btn quiet')
  return h('div', {}, go, box)
}
const ratings = () => h('fieldset', {}, h('legend', {}, 'Result'), Object.entries({ ...RATINGS, again: 'Send back for another try' }).map(([v, label]) => h('label', {}, h('input', { type: 'radio', name: 'rating', value: v, required: true }), label)))
function judge(t, reload) {
  const status = h('p', { role: 'status' }), comment = noteInput(t.comment), send = h('button', { class: 'btn' }, 'Send answer')
  return h('form', { class: 'panel form', onsubmit: async e => {
    e.preventDefault(); send.disabled = true; status.textContent = 'Sending …'
    try { await reviewTask(t.id, { corrected: '', comment: comment.value, rating: new FormData(e.target).get('rating') }); toast('Answer sent'); reload() } catch (err) { console.warn('review', err); send.disabled = false; status.textContent = failed }
  } }, h('h2', {}, 'Your answer'), h('label', {}, 'Comment (optional)', comment), ratings(), send, status)
}

function correct(t, reload, level) {
  const status = h('p', { role: 'status' })
  const text = h('textarea', { name: 'corrected', rows: '10', lang: langOf(t.answer), maxlength: '8000' }); text.value = t.answer
  const comment = noteInput(t.comment)
  const send = h('button', { class: 'btn' }, 'Send correction')
  const help = h('button', { type: 'button', class: 'btn quiet', onclick: async () => {
    if ((text.value.trim() !== t.answer.trim() || comment.value.trim()) && !confirm('Replace what you have written with the suggestion?')) return
    help.disabled = true; status.textContent = 'The tutor is reading the text …'
    const r = await ask({ mode: 'correct', level: langOf(t.answer) === 'mk' ? 'mk-a1' : level?.toLowerCase(), messages: [{ role: 'user', content: `Task: ${t.title}\n\nText:\n${t.answer}` }] }, { onText: s => { const c = splitCorrection(s); text.value = c.corrected; comment.value = c.comment } })
    help.disabled = false
    if (!r.text) { text.value = t.answer; status.textContent = WHY[r.code] ?? WHY.busy; return }
    status.textContent = 'This is only a suggestion. Read it before you send it.'
  } }, icon('spark'), 'Suggest a correction')
  return h('form', { class: 'panel form', onsubmit: async e => {
    e.preventDefault(); send.disabled = true; status.textContent = 'Sending …'
    const fixed = text.value.trim() === t.answer.trim() ? '' : text.value
    try { await reviewTask(t.id, { corrected: fixed, comment: comment.value, rating: new FormData(e.target).get('rating') }); toast('Correction sent'); reload() } catch (err) { console.warn('review', err); send.disabled = false; status.textContent = failed }
  } }, h('h2', {}, 'Correct the text'), h('details', {}, h('summary', {}, 'Show the original'), de(t.answer, 'p', 'own')), help,
  h('label', {}, 'Correct it right here. Every word you change is marked for the learner.', text), h('label', {}, 'Comment (optional)', comment),
  ratings(), send, status)
}

export function listsView() {
  return admin('Word lists', head('Word lists', h('a', { class: 'btn', href: '#/admin/list/new' }, 'New word list')), h('p', {}, 'Make your own vocabulary and give it as a task. Practised words join the word trainer.'),
    loaded('lists', allLists, lists => lists.length ? h('ul', { class: 'list' }, lists.map(l => h('li', {}, h('a', { href: `#/admin/list/${l.id}` }, h('span', { class: 'stop-text' }, h('strong', {}, l.title), h('span', {}, `${l.words.length} ${l.words.length === 1 ? 'word' : 'words'}`)), h('span', { class: 'score' }, 'Edit'))))) : h('p', { class: 'muted' }, 'No word lists yet.')))
}

// A list that was started somewhere else, for example from a learner's hardest words.
let draft = null
export function startList(title, words) { draft = { title, words }; location.hash = '#/admin/list/new' }

export function listEditView(id) {
  const isNew = id === 'new', begun = isNew ? draft : null
  draft = null
  return admin('Word lists', back('#/admin/lists', 'Word lists'), h('h1', {}, isNew ? 'New word list' : 'Edit word list'), loaded(`list/${id}`, () => Promise.all([allLists(), allTasks()]), ([lists, tasks]) => {
    const l = isNew ? null : lists.find(x => x.id === id)
    if (!isNew && !l) return h('p', {}, 'This list no longer exists.')
    const status = h('p', { role: 'status' })
    const words = h('textarea', { name: 'words', rows: '12', required: true, spellcheck: 'false', placeholder: 'der Hund, -e | dog | Der Hund ist groß.\nlaufen | to run' })
    words.value = l ?? begun ? listText((l ?? begun).words) : ''
    const voice = voiceBox(words, l?.words)
    const name = h('input', { name: 'title', required: true, maxlength: '80', value: l?.title ?? begun?.title ?? '' })
    const save = h('button', { class: 'btn' }, 'Save list')
    const used = l ? tasks.filter(t => t.list_id === l.id).length : 0
    return [h('form', { class: 'panel form', onsubmit: async e => {
      e.preventDefault()
      const { words: found, bad } = parseList(words.value)
      if (bad.length) { status.textContent = `The English meaning is missing here: ${bad.slice(0, 3).join('; ')}`; return }
      if (!found.length || found.length > 200) { status.textContent = found.length ? 'A list can have up to 200 words.' : 'Write at least one word.'; return }
      save.disabled = true; status.textContent = 'Saving …'
      try { const said = await voice.store(found, 'lists'); await saveList(l?.id, { title: String(new FormData(e.target).get('title')).trim(), words: said }); await removeFiles('voices', voice.unused(said)); toast(`Saved ${found.length} ${found.length === 1 ? 'word' : 'words'}`); location.hash = '#/admin/lists' } catch (err) { console.warn('list', err); save.disabled = false; status.textContent = failed }
    } }, h('label', {}, 'Name', name), writer(words, name, status),
    h('label', {}, 'Words, one per line: German or Macedonian | English | example', words),
    h('p', { class: 'muted' }, 'Write German nouns with der, die or das, and Macedonian nouns with (m), (f) or (n) after the word: книга (f), книги. The plural after a comma and the example are optional. Instead of | you can also type =.'), voice.el, save, status),
    l && h('div', { class: 'row' }, button('Delete list', async () => {
      if (!confirm(`Delete "${l.title}"? Its words leave the word trainer${used ? `, and ${used} ${used === 1 ? 'task' : 'tasks'} with it ${used === 1 ? 'is' : 'are'} deleted` : ''}. This cannot be undone.`)) return
      try { await deleteList(l.id); await removeFiles('voices', l.words.map(w => w.audio)); toast('List deleted'); location.hash = '#/admin/lists' } catch { toast('Not deleted. Check the connection and try again.') }
    }, 'btn quiet'))]
  }))
}

// The tutor writes a first version of a list; the admin checks it and saves it.
function writer(words, name, status) {
  const topic = h('input', { maxlength: '100', placeholder: 'In the kitchen' }), level = h('select', {}, levels.map(l => option(l.id, levelLabel(l)))), n = h('select', {}, ['10', '20', '30'].map(x => option(x, `${x} words`, x === '20')))
  const go = h('button', { type: 'button', class: 'btn quiet', onclick: async () => {
    if (!topic.value.trim()) { topic.focus(); status.textContent = 'Write a topic first.'; return }
    const before = words.value.trim()
    go.disabled = true; status.textContent = 'The tutor is writing the list …'
    const put = s => { words.value = [before, s].filter(Boolean).join('\n') }
    const r = await ask({ mode: 'words', level: level.value, messages: [{ role: 'user', content: `Topic: ${topic.value.trim()}. ${n.value} words.${before ? `\nDo not use these again:\n${before.slice(0, 3000)}` : ''}` }] }, { onText: put })
    go.disabled = false
    if (!r.text) { words.value = before; status.textContent = WHY[r.code] ?? WHY.busy; return }
    put(r.text); if (!name.value) name.value = topic.value.trim()
    status.textContent = 'Check the words before you save them. The tutor can be wrong.'
  } }, icon('spark'), 'Write the words')
  return h('details', { class: 'writer' }, h('summary', {}, 'Let the tutor write the list'), h('div', { class: 'form' }, h('label', {}, 'Topic', topic), h('div', { class: 'filters' }, h('label', {}, 'Level', level), h('label', {}, 'How many', n)), go))
}
