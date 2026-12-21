// A whole practice exam at A1: listening, reading, writing and speaking with the times and points of the real thing.
// The answers are kept on this device, so a reload does not end the exam.
import { h, de, button, icon } from '../ui.js'
import exams from '../../data/exam-a1.js'
import { store, addTest, addPoints } from '../store.js'
import { gradeExam, flatten } from '../exam.js'
import { toQuestion } from '../quiz.js'
import { field } from '../question.js'
import { speak, stop, hasVoice } from '../speech.js'
import { recorder, player, stopRecording } from './speak.js'

const KEY = 'deutsch-lernen:exam'
const PARTS = [['listening', 'Listening', 20], ['reading', 'Reading', 25], ['writing', 'Writing', 20], ['speaking', 'Speaking', 15]]
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) } catch { return null } }
const keep = s => { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* it lasts until the page is closed */ } }
const drop = () => { try { localStorage.removeItem(KEY) } catch { /* nothing kept */ } }
let ticking
addEventListener('hashchange', () => clearInterval(ticking))

export function examView(id) {
  const n = Number(id)
  const exam = exams[n - 1]
  if (!exam) return null
  const saved = load()
  let s = saved?.n === n ? saved : null
  const box = h('div', {}), clock = h('p', { class: 'clock', role: 'timer' })
  const save = () => keep(s)
  const begin = at => { s.part = at; s.ends = at < 3 ? Date.now() + PARTS[at][2] * 60000 : 0; save(); draw(); scrollTo({ top: 0 }); box.querySelector('h2')?.focus({ preventScroll: true }) }
  const leave = at => { stop(); stopRecording(); at + 1 < PARTS.length ? pause(at + 1) : rate() }
  const pause = at => { s.part = at; s.ends = 0; s.wait = true; save(); draw(); scrollTo({ top: 0 }) }

  function tick() {
    clearInterval(ticking)
    clock.textContent = ''
    if (!s?.ends) return
    const ends = s.ends, show = () => {
      const left = Math.max(0, Math.round((ends - Date.now()) / 1000))
      clock.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left`
      clock.classList.toggle('late', left < 120)
      if (left === 0) { clearInterval(ticking); leave(s.part) }
    }
    ticking = setInterval(show, 1000); show()
  }
  const question = (key, raw) => {
    const q = (cache[key] ??= key[0] === 'r' && raw[2]?.join?.('').length === 2 ? { ...toQuestion(raw), options: ['a', 'b'] } : toQuestion(raw))
    return h('div', { class: 'item' }, field({ ...q, ask: '' }, v => { s.answers[key] = v; save() }, { initial: s.answers[key] }).el)
  }
  const cache = {}
  function sound(key, item, plays) {
    if (!hasVoice()) return h('div', { class: 'text', lang: 'de' }, item.x.map(l => h('p', {}, l.replace(/^[AB]: /, ''))))
    const btn = button('', () => { s.plays[key] = (s.plays[key] ?? 0) + 1; save(); show(); speak(item.x, 0.9) }, 'btn quiet')
    const show = () => { const left = plays - (s.plays[key] ?? 0); btn.replaceChildren(icon('sound'), left ? `Play${plays > 1 ? ` (${left} left)` : ' (once)'}` : 'Played'); btn.disabled = left <= 0 }
    show()
    return h('div', { class: 'row' }, btn)
  }

  function draw() {
    if (!s) {
      const start = () => { if (saved && !confirm('Another practice exam is still open. Start this one and give up the other?')) return; s = { n, part: 0, wait: false, answers: {}, plays: {}, form: [], text: '', ends: 0 }; begin(0) }
      return box.replaceChildren(h('div', { class: 'panel' }, h('p', {}, 'This is like the real A1 exam: four parts, each with its own time. Plan about 80 minutes and a quiet place. You may take a break between the parts.'),
        h('table', { class: 'plain' }, h('thead', {}, h('tr', {}, ['Part', 'Time', 'Points'].map(t => h('th', { scope: 'col' }, t)))), h('tbody', {}, PARTS.map(([, name, min]) => h('tr', {}, h('th', { scope: 'row' }, name), h('td', {}, `${min} minutes`), h('td', {}, '25'))))),
        h('p', {}, 'You pass with 60 of 100 points. Your letter and the speaking part you judge yourself at the end, with the same questions an examiner asks.'), button('Start with listening', start)))
    }
    if (s.part === 4) return rate()
    const [id, name, min] = PARTS[s.part], head = [h('p', { class: 'count' }, `Part ${s.part + 1} of 4`), h('h2', { tabindex: '-1' }, name)]
    if (s.wait) { clearInterval(ticking); clock.textContent = ''; return box.replaceChildren(...head, h('div', { class: 'panel' }, h('p', {}, id === 'speaking' ? 'Speak aloud and record yourself. There is no clock; the real exam takes about 15 minutes.' : `You have ${min} minutes. The clock starts when you tap the button.`), button(`Start ${name.toLowerCase()}`, () => { s.wait = false; begin(s.part) }))) }
    const done = button(s.part < 3 ? 'Finish this part' : 'Finish the exam', () => { if (confirm(s.part < 3 ? 'Finish this part? You cannot come back to it.' : 'Finish the exam?')) leave(s.part) })
    box.replaceChildren(...head, ...BODY[id](), h('div', { class: 'row' }, done)); tick()
  }
  const BODY = {
    listening: () => exam.listening.flatMap((part, p) => [h('p', { class: 'how' }, part.how), ...part.items.map((it, i) => h('div', { class: 'panel' }, sound(`l${p}.${i}`, it, part.plays), question(`l${p}.${i}`, it.q)))]),
    reading: () => exam.reading.flatMap((part, p) => [h('p', { class: 'how' }, part.how), ...part.items.map((it, i) => h('div', { class: 'panel' }, it.t && de(it.t, 'h3'), h('div', { class: 'sheet', lang: 'de' }, it.x.split('\n').map(l => h('p', {}, l))), it.q.map((q, j) => question(`r${p}.${i}.${j}`, q))))]),
    writing: () => {
      const { form, mail } = exam.writing, count = h('p', { class: 'muted' })
      const area = h('textarea', { rows: '9', lang: 'de', 'aria-label': 'Your text', oninput: e => { s.text = e.target.value; save(); words() } })
      const words = () => { const n = area.value.trim() ? area.value.trim().split(/\s+/).length : 0; count.textContent = `${n} ${n === 1 ? 'word' : 'words'}` }
      area.value = s.text; words()
      return [h('p', { class: 'how' }, form.how), h('div', { class: 'panel form' }, de(form.x, 'p'), de(form.title, 'h3'), form.given.map(([k, v]) => h('p', { class: 'given', lang: 'de' }, `${k}: `, h('strong', {}, v))),
        form.fields.map(([label], i) => h('label', { lang: 'de' }, label, h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', value: s.form[i] ?? '', oninput: e => { s.form[i] = e.target.value; save() } })))),
      h('p', { class: 'how' }, 'Teil 2. Write a short letter or email.'), h('div', { class: 'panel' }, de(mail.de, 'p', 'task'), h('ul', {}, mail.pts.map(p => h('li', {}, p))), area, count)]
    },
    speaking: () => exam.speaking.map(part => {
      const mine = h('div', {})
      return h('div', { class: 'panel' }, h('p', {}, part.how), h('ul', { class: 'cards' }, part.cards.map(c => h('li', { lang: 'de' }, c))), recorder(({ url }) => mine.replaceChildren(player(url)), { max: 240 }), mine)
    }),
  }
  // What an examiner would ask about the letter and the speaking part
  function rate() {
    clearInterval(ticking); clock.textContent = ''; s.part = 4; s.wait = false; save()
    const { mail } = exam.writing, scale = ['Yes', 'Partly', 'No'], picks = (s.picks ??= {})
    const ask = (key, text, max) => h('fieldset', {}, h('legend', {}, text), h('div', { class: 'pick' }, scale.map((t, i) => h('label', {}, h('input', { type: 'radio', name: key, required: true, checked: picks[key] === max * [1, 0.5, 0][i], onchange: () => { picks[key] = max * [1, 0.5, 0][i]; save() } }), t))))
    const form = h('form', { class: 'panel form', onsubmit: e => { e.preventDefault(); finish() } }, h('h2', { tabindex: '-1' }, 'Judge your letter'), s.text.trim() ? de(s.text, 'p', 'own') : h('p', { class: 'muted' }, 'You did not write a letter.'), h('details', {}, h('summary', {}, 'Show an example answer'), de(mail.m, 'p')),
      s.text.trim() && [mail.pts.map((p, i) => ask(`w${i}`, `Did you cover this point clearly: ${p}`, 3)), ask('w3', 'Is there a greeting and a closing line that fit?', 1)],
      h('h2', {}, 'Judge your speaking'), exam.speaking.map((p, i) => [h('details', {}, h('summary', {}, `Example for part ${i + 1}`), de(p.m, 'p')), ask(`s${i}`, ['Did you say something about every word?', 'Did you ask and answer a question for each word?', 'Did you ask politely for each thing, and answer?'][i], p.max)]),
      h('button', { class: 'btn' }, 'See my result'))
    box.replaceChildren(h('p', { class: 'count' }, 'Almost done'), form); scrollTo({ top: 0 })
  }
  function finish() {
    const record = gradeExam(exam, n, s)
    drop(); const id = addTest(record); addPoints(Math.round(record.points / 2)); clearInterval(ticking)
    location.replace(`#/result/${id}`)
  }
  if (s) queueMicrotask(draw); else draw()
  return h('div', {}, h('a', { class: 'back', href: '#/tests' }, icon('back'), 'Tests'), h('div', { class: 'exam-head' }, h('h1', {}, `Practice exam A1, set ${n}`), clock), box)
}
export const examCount = exams.length
export const examQuestions = flatten
export const examOpen = n => load()?.n === n
