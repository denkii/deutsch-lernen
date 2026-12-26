// Tests, results, progress and the account page.
import { h, de, button, icon, bar, sign, toast, date } from '../ui.js'
import { STEPS, levels, allLevels, levelById, levelIdOf, lessonById, myLevel, course, courseOf, useCourse } from '../../data/index.js'
import { t as tr, lang, langName, levelLabel, COURSES } from '../lang.js'
import { store, addTest, addPoints, setStep, setProfile, signIn, signOut, changePassword, syncNow } from '../store.js'
import { isAdmin } from '../admin.js'
import { pointsOn, streak, dayKey } from '../state.js'
import { lessonTest, levelTest, grade } from '../quiz.js'
import { field } from '../question.js'
import { stop, hasVoice } from '../speech.js'
import { reminderPanel } from './remind.js'
import { stopReminder } from '../remind.js'
import { badgeList } from './badges.js'
import { getFeel, setFeel, tap } from '../feel.js'
import { celebrate, countUp } from '../motion.js'
import { examCount, examOpen } from './exam.js'
import { textPanel, audioPanel } from './learn.js'
import { emailResult, pdfFile, download, canShare } from '../mail.js'

const history = () => Object.entries(store.state.tests).sort((a, b) => b[1].t - a[1].t)
const resultRow = ([id, r]) => h('li', {}, h('a', { href: `#/result/${id}` }, h('span', { class: 'stop-text' }, de(r.title, 'strong'), h('span', {}, date(r.t))), h('span', { class: r.passed ? 'score ok' : 'score' }, `${r.score} %`)))

export function testsView() {
  const mine = myLevel(store.state.profile)
  const list = history().filter(([, r]) => courseOf(r.ref) === course)
  const best = ref => list.filter(([, r]) => r.ref === ref).reduce((m, [, r]) => Math.max(m, r.score), -1)
  const row = (ref, title, sub, href) => { const b = best(ref); return h('li', {}, h('a', { href }, h('span', { class: 'stop-text' }, de(title, 'strong'), h('span', {}, sub)), h('span', { class: b >= 60 ? 'score ok' : 'score' }, b < 0 ? 'Start' : `Best ${b} %`))) }
  return h('div', {}, h('h1', {}, 'Tests'), h('p', {}, 'During a test you get no hints. At the end you see your result, and you can send it to your email as a PDF.'),
    h('h2', {}, 'Level tests'), h('ul', { class: 'list' }, levels.map(l => row(l.id, `${l.name}: ${l.title}`, '26 questions and a writing task', `#/test/level/${l.id}`))),
    course === 'de' && [h('h2', {}, 'Practice exams A1'), h('p', {}, 'The complete exam with listening, reading, writing and speaking, with a clock and points like the real one.'), h('ul', { class: 'list' }, Array.from({ length: examCount }, (_, i) => row(`a1-exam-${i + 1}`, `Practice exam A1, set ${i + 1}`, examOpen(i + 1) ? 'You are in the middle of it' : 'About 80 minutes', `#/exam/${i + 1}`)))],
    h('h2', {}, `Lesson tests in ${mine.name}`), h('ul', { class: 'list' }, mine.lessons.map(l => row(l.id, l.title, l.en, `#/test/lesson/${l.id}`))),
    list.length > 0 && [h('h2', {}, 'My results'), h('ul', { class: 'list' }, list.slice(0, 20).map(resultRow))])
}

// A test left half-way continues where it was, as long as the page stays open.
const open = new Map()

export function testView(kind, ref) {
  const lesson = kind === 'lesson' ? lessonById(ref) : null
  const level = levelById(kind === 'lesson' ? levelIdOf(ref) : ref)
  if (!level || (kind === 'lesson' && !lesson)) return null
  const key = `${kind}/${ref}`
  if (!open.has(key)) open.set(key, { test: lesson ? lessonTest(lesson, level) : levelTest(level), answers: [], page: -1, text: '' })
  const s = open.get(key), { test } = s
  const total = test.sections.reduce((n, x) => n + x.questions.length, 0)
  const pages = test.sections.length + (test.write ? 1 : 0)
  const box = h('div', {})
  const turn = to => { stop(); s.page = to; draw(); scrollTo({ top: 0 }); box.querySelector('h2')?.focus({ preventScroll: true }) }
  const hand = () => {
    const missing = total - Array.from({ length: total }, (_, i) => s.answers[i]).filter(a => a !== undefined && a !== '').length
    if (missing && !confirm(`${missing} ${missing === 1 ? 'question is' : 'questions are'} not answered yet. Finish the test anyway?`)) return
    stop()
    const g = grade(test, s.answers)
    const record = { t: Date.now(), kind, ref, title: test.title, ...g }
    if (s.text.trim()) record.writing = { task: test.write.de, text: s.text.trim().slice(0, 4000), model: test.write.m }
    const id = addTest(record)
    addPoints(g.points)
    setStep(`${ref}/test`, g.score)
    open.delete(key)
    location.replace(`#/result/${id}`)
  }
  const draw = () => {
    if (s.page < 0) return box.replaceChildren(h('div', { class: 'panel' }, h('p', {}, `${total} questions in ${test.sections.length} parts${test.write ? ', then a writing task that is not scored' : ''}. You need 60 % to pass.`), !hasVoice() && h('p', { class: 'note voice-note' }, `This device has no ${langName()} voice, so the listening part shows the text instead.`), button('Start the test', () => turn(0))))
    const last = s.page === pages - 1
    const nav = h('div', { class: 'row' }, last ? button('Finish the test', hand) : button('Next part', () => turn(s.page + 1)), s.page > 0 && button('Previous part', () => turn(s.page - 1), 'btn quiet'))
    const count = h('p', { class: 'count' }, `Part ${s.page + 1} of ${pages}`)
    if (s.page === test.sections.length) {
      const area = h('textarea', { rows: '10', lang: lang(), 'aria-label': 'Your text', oninput: e => { s.text = e.target.value } })
      area.value = s.text
      return box.replaceChildren(count, h('h2', { tabindex: '-1' }, 'Writing (not scored)'), h('div', { class: 'panel' }, de(test.write.de, 'p', 'task'), h('ul', {}, test.write.pts.map(p => h('li', {}, p))), area, h('p', { class: 'muted' }, 'Your text and an example answer will be in the PDF, so a teacher or friend can read it.')), nav)
    }
    const section = test.sections[s.page]
    const from = test.sections.slice(0, s.page).reduce((n, x) => n + x.questions.length, 0)
    box.replaceChildren(count, h('h2', { tabindex: '-1' }, section.name), ...[section.text && textPanel(section.title, section.text), section.audio && audioPanel(section.audio, { transcript: false })].filter(Boolean),
      h('ol', { class: 'paper', start: String(from + 1) }, section.questions.map((q, i) => h('li', { class: 'panel' }, field(q, v => { s.answers[from + i] = v }, { initial: s.answers[from + i] }).el))), nav)
  }
  draw()
  return h('div', {}, h('a', { class: 'back', href: '#/tests' }, icon('back'), 'Tests'), de(test.title, 'h1'), box)
}

const MAIL = {
  signed_out: 'Sign in first, so the app knows your email address. You can already share or save the PDF.',
  not_configured: 'Sending by email is not switched on yet. Share the PDF to your mail app, or save it.',
  mail_failed: 'The email could not be sent. Share the PDF to your mail app, or save it.',
  offline: 'No connection to the server. Try again later, or save the PDF.',
  bad_request: 'The email could not be sent. Save the PDF instead.',
}

export function resultView(id) {
  const r = store.state.tests[id]
  if (!r) return null
  const status = h('p', { role: 'status' })
  const busy = (btn, work) => async () => { btn.disabled = true; try { await work() } catch (e) { console.error(e); status.textContent = 'The PDF could not be made. Reload the page and try again.' } finally { btn.disabled = false } }
  const mail = button('Email me the PDF')
  mail.addEventListener('click', busy(mail, async () => {
    status.textContent = 'Sending …'
    const code = await emailResult(r)
    status.textContent = code === 'sent' ? `Sent to ${store.user.email}. Look in your spam folder if it does not arrive.` : MAIL[code] ?? MAIL.mail_failed
  }))
  const save = button('Save PDF', null, 'btn quiet')
  save.addEventListener('click', busy(save, async () => { download(await pdfFile(r)); status.textContent = 'PDF saved.' }))
  const share = button('Share PDF', null, 'btn quiet')
  share.addEventListener('click', busy(share, async () => {
    const file = await pdfFile(r)
    try { await navigator.share({ files: [file], title: r.title }) } catch (e) { if (e.name !== 'AbortError') { download(file); status.textContent = 'Sharing did not work, so the PDF was saved.' } }
  }))
  const shareable = canShare(new File(['x'], 'x.pdf', { type: 'application/pdf' }))
  const score = sign(`${r.score} %`, r.title, { tag: 'p' }), fresh = Date.now() - new Date(r.t).getTime() < 120000
  countUp(score.querySelector('.sign-name'), r.score, 900, n => `${n} %`)
  if (fresh && r.passed) setTimeout(() => celebrate({ big: true }), 350)
  return h('div', {}, h('a', { class: 'back', href: '#/tests' }, icon('back'), 'Tests'),
    h('header', { class: 'level-head' }, score, h('div', {}, h('h1', { lang: lang() }, tr(r.passed ? 'passed' : 'notPassed')),
      h('p', {}, r.passed ? `You passed with ${r.points} of ${r.max} points.` : `You have ${r.points} of ${r.max} points and need 60 % to pass. Look at the mistakes below and try again.`), h('p', { class: 'muted' }, date(r.t)))),
    h('div', { class: 'row' }, mail, shareable && share, save), status,
    h('h2', {}, 'Points'), h('ul', { class: 'points' }, r.sections.map(s => h('li', {}, h('span', {}, s.name), bar(s.points, s.max, s.name), h('span', {}, `${s.points} / ${s.max}`)))),
    r.wrong.length ? [h('h2', {}, 'Your mistakes'), h('ul', { class: 'mistakes' }, r.wrong.map(w => h('li', {}, h('p', {}, h('span', { class: 'muted' }, `${w.section}: `), w.q), h('p', {}, 'You: ', de(w.given)), h('p', {}, 'Right: ', de(w.right, 'strong')), w.why && h('p', { class: 'muted' }, w.why))))] : h('p', {}, 'No mistakes. ', de(tr('perfect'))),
    r.writing && [h('h2', {}, 'Your text'), de(r.writing.text, 'p', 'own'), h('details', {}, h('summary', {}, 'Show an example answer'), de(r.writing.model, 'p', 'own'))],
    h('div', { class: 'row' }, h('a', { class: 'btn', href: r.kind === 'exam' ? `#/exam/${r.ref.split('-').at(-1)}` : `#/test/${r.kind}/${r.ref}` }, r.passed ? 'Take it again' : 'Try again'), h('a', { class: 'btn quiet', href: '#/' }, 'Back to learning')))
}

export const facts = rows => h('dl', { class: 'facts' }, rows.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, String(v)))))
// Lessons done per level. "started" leaves out untouched levels and the links; null if nothing is left.
export function levelBars(steps, { started = false } = {}) {
  const rows = allLevels.map(l => {
    const max = l.lessons.length * STEPS.length, n = l.lessons.reduce((k, x) => k + STEPS.filter(([s]) => steps[`${x.id}/${s}`]).length, 0)
    const passed = (steps[`${l.id}/test`]?.s ?? 0) >= 60
    if ((started || l.course !== course) && !n && !passed) return null
    return h('li', {}, started ? h('span', {}, levelLabel(l)) : h('a', { href: `#/level/${l.id}` }, levelLabel(l)), bar(n, max, `${levelLabel(l)} lessons`), h('span', {}, passed ? 'Test passed' : `${Math.round((n / max) * 100)} %`))
  }).filter(Boolean)
  return rows.length ? h('ul', { class: 'points' }, rows) : null
}

export function progressView() {
  const st = store.state, now = new Date()
  const week = Array.from({ length: 7 }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + i, 12))
  const pts = week.map(d => pointsOn(st, dayKey(d))), top = Math.max(st.profile.goal, ...pts)
  const total = Object.keys(st.days).reduce((n, d) => n + pointsOn(st, d), 0), list = history()
  return h('div', {}, h('h1', {}, 'My progress'),
    facts([['Days in a row', streak(st)], ['Points in total', total], ['Words collected', Object.keys(st.cards).length], ['Tests passed', list.filter(([, r]) => r.passed).length]]),
    h('h2', {}, 'This week'), h('ol', { class: 'week' }, week.map((d, i) => h('li', {}, h('span', { class: 'n' }, String(pts[i])), h('span', { class: pts[i] >= st.profile.goal ? 'col full' : 'col', style: `height:${Math.max(3, (pts[i] / top) * 100)}px` }), h('span', {}, d.toLocaleDateString('en-GB', { weekday: 'short' }))))), h('p', { class: 'muted' }, `Your goal is ${st.profile.goal} points a day.`),
    h('h2', {}, 'Badges'), badgeList(st),
    h('h2', {}, 'Levels'), levelBars(st.steps),
    list.length > 0 && [h('h2', {}, 'Test results'), h('ul', { class: 'list' }, list.map(resultRow))])
}

export const syncText = () => ({ off: '', busy: 'Saving …', ok: 'All progress is saved online.', error: 'Not saved online yet. Your progress is safe on this device and will be sent when the connection is back.' })[store.sync]

export function accountView() {
  const p = store.state.profile, status = h('p', { role: 'status' }), now = globalThis.getLook()
  const looks = h('form', { class: 'panel form', onchange: e => { const d = new FormData(e.currentTarget); setProfile({ theme: d.get('theme'), look: d.get('look') }); globalThis.setLook({ theme: d.get('theme'), mode: d.get('look') }) } },
    h('h2', {}, 'Design'), h('fieldset', {}, h('legend', { class: 'sr' }, 'Design'), h('div', { class: 'looks' }, Object.entries(globalThis.LOOKS).map(([id, [name, about, color]]) => h('label', { class: 'look', style: `--picked:${color}` }, h('input', { type: 'radio', name: 'theme', value: id, checked: id === now.theme }),
      h('span', { class: 'look-pic', 'data-theme': id }, h('span', { class: 'sign' }, de(tr('hello'), 'span', 'sign-name'))), de(name, 'strong'), h('small', {}, about))))),
    h('fieldset', {}, h('legend', {}, 'Brightness'), h('div', { class: 'pick' }, [['auto', 'Like my device'], ['light', 'Light'], ['dark', 'Dark']].map(([v, t]) => h('label', {}, h('input', { type: 'radio', name: 'look', value: v, checked: v === now.mode }), t)))))
  const now2 = getFeel()
  const feel = h('form', { class: 'panel form', onchange: e => { const d = new FormData(e.currentTarget); setFeel({ haptics: d.has('haptics'), sounds: d.has('sounds') }); tap(); toast('Saved on this device') } },
    h('h2', {}, 'Feel'), h('label', { class: 'switch' }, h('input', { type: 'checkbox', role: 'switch', name: 'haptics', checked: now2.haptics }), 'Vibration on tap'),
    h('label', { class: 'switch' }, h('input', { type: 'checkbox', role: 'switch', name: 'sounds', checked: now2.sounds }), 'Sounds for right and wrong answers'),
    h('p', { class: 'muted fine' }, 'Sounds follow the silent switch of your phone.'))
  const settings = h('form', { class: 'panel form', onsubmit: e => { e.preventDefault(); const d = new FormData(e.target); useCourse(d.get('course')); setProfile({ name: String(d.get('name')).trim().slice(0, 40), goal: Number(d.get('goal')), course: d.get('course'), latin: d.has('latin') }); toast('Settings saved') } },
    h('h2', {}, 'Settings'), h('label', {}, 'Your first name', h('input', { name: 'name', value: p.name ?? '', autocomplete: 'given-name', maxlength: '40' })),
    h('label', {}, 'I am learning', h('select', { name: 'course' }, Object.entries(COURSES).map(([id, c]) => h('option', { value: id, selected: id === course }, `${c.name} (${c.own})`)))),
    h('label', { class: 'switch' }, h('input', { type: 'checkbox', role: 'switch', name: 'latin', checked: p.latin !== false }), 'Show Macedonian words in Latin letters too'),
    h('label', {}, 'Daily goal', h('select', { name: 'goal' }, [[10, 'Easy: 10 points'], [20, 'Normal: 20 points'], [40, 'Keen: 40 points'], [60, 'Intensive: 60 points']].map(([v, t]) => h('option', { value: String(v), selected: v === p.goal }, t)))), h('button', { class: 'btn quiet' }, 'Save settings'))
  if (!store.user) {
    const btn = h('button', { class: 'btn' }, 'Sign in')
    const form = h('form', { class: 'panel form', onsubmit: async e => {
      e.preventDefault(); const d = new FormData(form); btn.disabled = true; status.textContent = 'Signing in …'
      const err = await signIn(String(d.get('email')).trim(), String(d.get('password'))).catch(() => 'offline'); btn.disabled = false
      if (!err) { toast('Signed in'); location.hash = '#/' } else status.textContent = err === 'wrong' ? 'Email or password is not right. Check both and try again.' : 'Could not reach the server. Check the connection and try again.'
    } }, h('h2', {}, 'Sign in'), h('p', {}, 'Your progress is then saved online and is the same on every device. What you have learned on this device so far comes with you.'),
    h('label', {}, 'Email', h('input', { type: 'email', name: 'email', required: true, autocomplete: 'username' })), h('label', {}, 'Password', h('input', { type: 'password', name: 'password', required: true, autocomplete: 'current-password' })), btn, status)
    return h('div', {}, h('h1', {}, 'Account'), form, looks, feel, settings)
  }
  const sync = h('p', { id: 'sync' }, syncText())
  const admin = h('div', { class: 'panel', hidden: true }, h('h2', {}, 'Admin'), h('p', {}, 'Give tasks, correct texts and see how everyone is getting on.'), h('a', { class: 'btn', href: '#/admin' }, 'Open the admin area'))
  isAdmin().then(yes => { admin.hidden = !yes }, () => {})
  const pw = h('form', { class: 'panel form', onsubmit: async e => { e.preventDefault(); const f = e.target, err = await changePassword(String(new FormData(f).get('password'))).catch(() => 'No connection.'); status.textContent = err ?? 'Password changed.'; if (!err) f.reset() } },
    h('h2', {}, 'Change password'), h('input', { type: 'email', value: store.user.email, autocomplete: 'username', hidden: true, readonly: true }), h('label', {}, 'New password, at least 8 characters', h('input', { type: 'password', name: 'password', required: true, minlength: '8', autocomplete: 'new-password' })), h('button', { class: 'btn quiet' }, 'Change password'), status)
  return h('div', {}, h('h1', {}, 'Account'), h('div', { class: 'panel' }, h('h2', {}, 'Signed in'), h('p', {}, store.user.email), sync, h('div', { class: 'row' }, button('Save now', syncNow, 'btn quiet'),
    button('Sign out', async () => { await stopReminder().catch(() => {}); const saved = await signOut(); toast(saved ? 'Signed out' : 'Signed out. Unsaved progress stays on this device until you sign in again.'); location.hash = '#/' }, 'btn quiet'))), admin, reminderPanel(), looks, feel, settings, pw,
    h('p', { class: 'muted fine' }, 'The people who run this site see your points, lessons, word levels, test results, how often you ask the tutor, and the texts and recordings you hand in for a task. They get an email when you hand something in, finish a task or pass a test, and a weekly summary. If you have a duel, the other person sees your first name and your points of the week. Nobody sees your notes, your other texts and recordings or your chats with the tutor.'))
}
