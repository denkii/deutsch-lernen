// The admin's own lessons, recordings for words, and which emails to get.
import { h, button, toast } from '../ui.js'
import { parseList, listText, parseQuestions, questionsText } from '../tasks.js'
import { allOwn, saveOwn, deleteOwn, allTasks, mailChoice, setMailChoice } from '../admin.js'
import { upload, removeFiles, voiceUrls } from '../voice.js'
import { admin, head, loaded, back, people } from './admin.js'
import { recorder, player } from './speak.js'

const failed = 'Not saved. Check the connection and try again.'

// Lets the admin say each word. Nothing is sent before the page is saved: store() uploads what is new
// and gives the words with their files; unused() are files that are no longer needed.
export function voiceBox(area, before = []) {
  const had = new Map(before.filter(w => w.audio).map(w => [w.de, w.audio])), fresh = new Map(), gone = new Set(), list = h('ul', { class: 'say-words' })
  const draw = async () => {
    const { words } = parseList(area.value)
    const urls = await voiceUrls(words.map(w => (gone.has(w.de) ? null : had.get(w.de)))).catch(() => [])
    list.replaceChildren(...(words.length ? words.map((w, i) => {
      const heard = h('div', {}), show = url => heard.replaceChildren(player(url, `Recording of ${w.de}`), button('Remove', () => { fresh.delete(w.de); gone.add(w.de); heard.replaceChildren() }, 'btn quiet'))
      if (fresh.has(w.de)) show(fresh.get(w.de).url); else if (urls[i]) show(urls[i])
      return h('li', {}, h('strong', { lang: 'de' }, w.de.split(',')[0]), recorder(r => { fresh.set(w.de, r); gone.delete(w.de); show(r.url) }, { max: 15, label: heard.childElementCount ? 'Record again' : 'Record' }), heard)
    }) : [h('li', {}, 'Write the words first.')]))
  }
  const el = h('details', { class: 'writer', ontoggle: () => { if (el.open) draw() } }, h('summary', {}, 'Record the words in your own voice'), h('p', { class: 'muted' }, 'Learners then hear you instead of the computer voice. The recordings are saved together with the page.'), button('Show new words', draw, 'btn quiet'), list)
  return {
    el,
    store: (words, folder) => Promise.all(words.map(async w => {
      const audio = fresh.has(w.de) ? await upload('voices', folder, crypto.randomUUID(), fresh.get(w.de)) : gone.has(w.de) ? null : had.get(w.de)
      return audio ? { ...w, audio } : w
    })),
    unused: words => [...had.values()].filter(path => !words.some(w => w.audio === path)),
  }
}

export function ownListView() {
  return admin('Own lessons', head('Own lessons', h('a', { class: 'btn', href: '#/admin/own/new' }, 'New lesson')), h('p', {}, 'Write lessons about the two of you: your first trip, favourite places, private jokes. You can read them aloud in your own voice.'),
    loaded('own', () => Promise.all([allOwn(), people()]), ([list, who]) => list.length ? h('ul', { class: 'list' }, list.map(l => h('li', {}, h('a', { href: `#/admin/own/${l.id}` }, h('span', { class: 'stop-text' }, h('strong', {}, l.title), h('span', {}, `${l.user_id ? `For ${who.find(p => p.id === l.user_id)?.name ?? 'one learner'}` : 'For everybody'}, ${l.published ? 'visible' : 'draft'}`)), h('span', { class: 'score' }, 'Edit'))))) : h('p', { class: 'panel' }, 'No lessons yet. Write the first one.')))
}

export function ownEditView(id) {
  const isNew = id === 'new'
  return admin('Own lessons', back('#/admin/own', 'Own lessons'), h('h1', {}, isNew ? 'New lesson' : 'Edit lesson'), loaded(`own/${id}`, () => Promise.all([allOwn(), people(), allTasks()]), ([list, who, tasks]) => {
    const l = isNew ? null : list.find(x => x.id === id)
    if (!isNew && !l) return h('p', {}, 'This lesson no longer exists.')
    const status = h('p', { role: 'status' }), option = (value, label, selected) => h('option', { value, selected }, label)
    const area = (name, rows, value, placeholder, max) => { const a = h('textarea', { name, rows: String(rows), placeholder, maxlength: String(max), lang: 'de' }); a.value = value ?? ''; return a }
    const body = area('body', 8, l?.body, 'Im Sommer waren wir in …', 6000), words = area('words', 6, listText(l?.words ?? []), 'der Strand, ¨-e | beach | Der Strand war leer.', 8000)
    const questions = area('questions', 5, questionsText(l?.questions ?? []), 'Wo waren wir im Sommer? | am Meer | in den Bergen | zu Hause\nEs hat geregnet. | falsch', 8000)
    const voice = voiceBox(words, l?.words), heard = h('div', {})
    let spoken = null, dropped = false
    const show = url => heard.replaceChildren(player(url, 'Recording of the text'), button('Remove', () => { spoken = null; dropped = true; heard.replaceChildren() }, 'btn quiet'))
    if (l?.audio) voiceUrls([l.audio]).then(([url]) => { if (url && !spoken && !dropped) show(url) }, () => {})
    const save = h('button', { class: 'btn' }, 'Save lesson'), used = l ? tasks.filter(t => t.own_id === l.id).length : 0
    const submit = async e => {
      e.preventDefault()
      const d = new FormData(e.target), w = parseList(words.value), q = parseQuestions(questions.value)
      if (w.bad.length) { status.textContent = `The English meaning is missing here: ${w.bad.slice(0, 3).join('; ')}`; return }
      if (q.bad.length) { status.textContent = `This question needs answers that differ, separated by |: ${q.bad[0]}`; return }
      if (w.words.length > 60 || q.questions.length > 20) { status.textContent = 'A lesson can have up to 60 words and 20 questions.'; return }
      if (!body.value.trim() && !w.words.length && !q.questions.length) { status.textContent = 'Write a text, words or questions.'; return }
      save.disabled = true; status.textContent = 'Saving …'
      try {
        const said = await voice.store(w.words, 'lessons'), audio = spoken ? await upload('voices', 'lessons', crypto.randomUUID(), spoken) : dropped ? null : l?.audio ?? null
        await saveOwn(l?.id, { title: String(d.get('title')).trim(), en: String(d.get('en')).trim(), body: body.value.trim(), audio, words: said, questions: q.questions, user_id: d.get('who') || null, published: d.has('published') })
        await removeFiles('voices', [...voice.unused(said), l?.audio !== audio && l?.audio])
        toast('Lesson saved'); location.hash = '#/admin/own'
      } catch (err) { console.warn('own lesson', err); save.disabled = false; status.textContent = failed }
    }
    return [h('form', { class: 'panel form', onsubmit: submit }, h('label', {}, 'Title in German', h('input', { name: 'title', required: true, maxlength: '80', lang: 'de', placeholder: 'Unser Sommer am Meer', value: l?.title ?? '' })),
      h('label', {}, 'What it is about, in English (optional)', h('input', { name: 'en', maxlength: '160', placeholder: 'Our summer by the sea', value: l?.en ?? '' })),
      h('label', {}, 'For', h('select', { name: 'who' }, option('', 'Everybody'), who.map(p => option(p.id, p.name, p.id === l?.user_id)))),
      h('label', {}, 'Text in German', body), h('div', {}, h('p', { class: 'field-name' }, 'Read the text aloud (optional)'), recorder(r => { spoken = r; show(r.url) }, { max: 300 }), heard),
      h('label', {}, 'Words, one per line: German | English | example', words), voice.el,
      h('label', {}, 'Questions, one per line: question | right answer | wrong answer | wrong answer', questions), h('p', { class: 'muted' }, 'For true or false, write just “richtig” or “falsch” as the answer.'),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'published', checked: l?.published ?? true }), 'Learners can see it'), save, status),
    l && h('div', { class: 'row' }, h('a', { class: 'btn quiet', href: '#/admin/new' }, 'Give it as a task'), button('Delete lesson', async () => {
      if (!confirm(`Delete "${l.title}" with its recordings?${used ? ` ${used} ${used === 1 ? 'task' : 'tasks'} with it ${used === 1 ? 'is' : 'are'} deleted too.` : ''} This cannot be undone.`)) return
      try { await deleteOwn(l.id); await removeFiles('voices', [l.audio, ...l.words.map(w => w.audio)]); toast('Lesson deleted'); location.hash = '#/admin/own' } catch { toast('Not deleted. Check the connection and try again.') }
    }, 'btn quiet'))]
  }))
}

export function emailsView() {
  return admin('Emails', head('Emails'), loaded('emails', mailChoice, choice => {
    const status = h('p', { role: 'status' }), row = (name, title, text) => h('label', { class: 'check' }, h('input', { type: 'checkbox', name, checked: choice[name] }), h('span', {}, h('strong', {}, title), h('span', { class: 'muted' }, text)))
    return h('form', { class: 'panel form', onsubmit: async e => {
      e.preventDefault(); const d = new FormData(e.target); status.textContent = ''
      try { await setMailChoice({ news: d.has('news'), weekly: d.has('weekly') }); toast('Saved') } catch { status.textContent = failed }
    } }, h('p', {}, 'Emails that you get as an admin. They come from the same address as the tasks and are written in German.'),
    row('news', 'When something happens', 'A learner hands in a task, finishes one or passes a test. Arrives within about ten minutes.'), row('weekly', 'Weekly report', 'Every Sunday evening: points, days, tests and tasks of every learner.'), h('button', { class: 'btn' }, 'Save'), status)
  }))
}
