// Saying sentences aloud: record, see which words were understood, listen to yourself. Also today's ten minutes.
import { h, de, button, icon, bar, toast } from '../ui.js'
import { store, mark, addPoints, reviewWord } from '../store.js'
import { dayKey } from '../state.js'
import { levelById, levelIdOf, myWord, myLevel } from '../../data/index.js'
import { t as tr, lang } from '../lang.js'
import { langOf } from '../script.js'
import { diffWords } from '../check.js'
import { speak, hasVoice } from '../speech.js'
import { canRecord, record, hear, WHY_NOT } from '../record.js'
import { toQuestion, reviewQuestion, shuffle, dictation } from '../quiz.js'
import { runner } from '../question.js'
import { todayPlan, planReady, sentencesOf } from '../plan.js'
import { celebrate } from '../motion.js'

let running = null // only one recording at a time, and none after the page has changed
export function stopRecording() { running?.cancel(); running = null }
addEventListener('hashchange', stopRecording)

// A big button that records. onDone gets { blob, type, url }.
export function recorder(onDone, { max = 60, label = 'Record', again = 'Record again' } = {}) {
  const status = h('p', { role: 'status', class: 'muted' }), text = h('span', {}, label)
  let rec = null, busy = false, clock
  const btn = h('button', { type: 'button', class: 'btn mic', onclick: () => (rec ? end() : begin()) }, icon('mic'), text)
  const idle = () => { clearInterval(clock); btn.classList.remove('on'); text.textContent = again; rec = null }
  const begin = async () => {
    if (busy) return
    busy = true; status.textContent = 'Starting the microphone …'
    try {
      stopRecording()
      const mine = await record({ max, onLimit: () => end() })
      if (!btn.isConnected) return void mine.cancel()
      rec = running = { finish: mine.finish, cancel: () => { mine.cancel(); idle() } }
      btn.classList.add('on'); status.textContent = 'Speak now, then tap Stop.'
      const start = Date.now(), show = () => { text.textContent = `Stop (${Math.floor((Date.now() - start) / 1000)} s)` }
      show(); clock = setInterval(show, 500)
    } catch (e) { console.warn('record', e?.name); status.textContent = WHY_NOT[e?.name] ?? 'The microphone could not be started. Close other apps that use it and try again.' } finally { busy = false }
  }
  const end = async () => {
    const mine = rec
    if (!mine || busy) return
    busy = true
    const r = await mine.finish(); running = null; idle(); busy = false; status.textContent = ''
    if (r.ms < 700) { status.textContent = 'That was very short. Tap, speak, then tap again.'; return }
    onDone({ ...r, url: URL.createObjectURL(r.blob) }, status)
  }
  return h('div', { class: 'record' }, canRecord() ? btn : h('p', { class: 'note' }, 'This browser cannot record. Say the sentences aloud anyway.'), status)
}
export const player = (url, label = 'Your recording') => h('audio', { controls: true, src: url, preload: 'metadata', 'aria-label': label })

// Asks for each sentence in turn. onDone gets how many were said well.
export function sayRunner(box, sentences, onDone) {
  let at = 0, well = 0
  const next = () => {
    if (at >= sentences.length) return onDone({ right: well, total: sentences.length })
    const text = sentences[at++], result = h('div', { 'aria-live': 'polite' })
    let counted = false
    const go = button(at < sentences.length ? 'Next sentence' : 'Finish', next, 'btn quiet')
    const rec = recorder(async ({ blob, type, url }, status) => {
      result.replaceChildren(player(url))
      status.textContent = 'Listening to what you said …'
      if (!counted) { counted = true; mark(`said:${dayKey()}`) }
      const r = await hear({ blob, type, lang: langOf(text) })
      if (!result.isConnected) return
      status.textContent = ''
      if (r.code) return result.append(h('p', { class: 'muted' }, WHY_NOT[r.code] ?? WHY_NOT.busy))
      const words = diffWords(r.text, text), ok = words.filter(w => w.ok).length, good = ok / words.length >= 0.8
      if (good && !result.dataset.won) { result.dataset.won = '1'; well++; addPoints(1) }
      result.prepend(h('div', { class: `feedback ${good ? 'ok' : 'no'}` }, h('p', { class: 'verdict' }, icon(good ? 'ok' : 'sound'), good ? de(tr(ok === words.length ? 'perfect' : 'veryGood')) : `${ok} of ${words.length} words understood`),
        h('p', { class: 'said', lang: lang() }, words.flatMap(w => [w.ok ? w.word : h('strong', { class: 'missed' }, w.word), ' '])),
        !good && h('p', { class: 'why' }, r.text ? ['The computer heard: ', de(r.text)] : 'Nothing was understood. Speak a little louder and closer to the phone.')))
      go.className = 'btn'
    })
    box.replaceChildren(bar(at - 1, sentences.length, 'Sentences done'), h('p', { class: 'count' }, `Sentence ${at} of ${sentences.length}`), h('p', { class: 'ask' }, 'Listen, then say it aloud.'),
      h('p', { class: 'prompt', lang: lang() }, text), h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn quiet sound', onclick: () => { stopRecording(); speak(text) } }, icon('sound'), 'Listen'), button('Slowly', () => { stopRecording(); speak(text, 0.65) }, 'btn quiet')), rec, result, h('div', { class: 'row' }, go))
  }
  next()
}
export const sayNote = () => h('p', { class: 'muted fine' }, 'Your recording is sent to the speech service Groq only to turn it into text. This site does not keep it.')

export function speakView() {
  const level = myLevel(store.state.profile)
  const started = level.lessons.filter(l => Object.keys(store.state.steps).some(k => k.startsWith(`${l.id}/`)))
  const box = h('div', { class: 'panel' })
  const start = () => sayRunner(box, shuffle((started.length ? started : level.lessons.slice(0, 1)).flatMap(sentencesOf)).slice(0, 5), r => {
    const more = button('Five more', start)
    box.replaceChildren(h('h2', { lang: lang() }, tr(r.right === r.total ? 'excellent' : 'wellDone')), h('p', {}, `${r.right} of ${r.total} sentences were understood well.`), h('div', { class: 'row' }, more, h('a', { class: 'btn quiet', href: '#/' }, 'Back to learning')))
    more.focus({ preventScroll: true })
  })
  box.append(h('p', {}, 'You hear a sentence and say it into your phone. Then you see which words were understood.'), button('Start with five sentences', start))
  return h('div', {}, h('a', { class: 'back', href: '#/' }, icon('back'), 'Home'), h('h1', {}, 'Speaking practice'), box, sayNote())
}

// ---- today's ten minutes ----
export const planDone = () => !!store.state.marks[`plan:${dayKey()}`]
export function planCard() {
  if (!planReady(store.state)) return null
  return h('a', { class: `plan ${planDone() ? 'done' : ''}`, href: '#/today' }, icon(planDone() ? 'ok' : 'spark'), h('span', {}, h('strong', {}, planDone() ? 'Today’s ten minutes are done' : 'Your ten minutes for today'), h('span', {}, planDone() ? 'You can do another round.' : 'Your hard words, your mistakes, a little listening and speaking')))
}

export function todayView() {
  const box = h('div', { class: 'panel' }), top = h('div', {}, h('a', { class: 'back', href: '#/' }, icon('back'), 'Home'), h('h1', {}, 'Your ten minutes'))
  const plan = todayPlan(store.state), level = myLevel(store.state.profile)
  const parts = [
    ['Words that need you', plan.words.length, 'words', done => runner(box, plan.words.map(id => reviewQuestion(myWord(id), levelById(levelIdOf(id)) ?? level, store.state.cards[id].box)), { onEach: (q, ok) => reviewWord(q.wordId, ok), onDone: done })],
    ['Exercises from your weak spots', plan.repair.length, 'exercises', done => runner(box, plan.repair.map(q => toQuestion(q)), { onDone: done })],
    [hasVoice() ? 'Listen and write' : 'Write it down', plan.listen.length, 'sentences', done => runner(box, plan.listen.map(s => dictation(s, hasVoice())), { onDone: done })],
    ['Say it aloud', plan.say.length, 'sentences', done => sayRunner(box, plan.say, done)],
  ].filter(p => p[1])
  if (!parts.length) { box.append(h('p', {}, 'The daily plan is made from what you have learned. Do the first steps of a lesson, then it is ready.'), h('a', { class: 'btn', href: '#/' }, 'Go to my lesson')); top.append(box); return top }
  const list = at => h('ol', { class: 'plan-parts' }, parts.map(([name, n, what], i) => h('li', { class: i < at ? 'full' : i === at ? 'now' : '' }, h('span', { class: 'stop' }, i < at ? icon('ok') : String(i + 1)), h('span', {}, name, h('span', { class: 'muted' }, ` ${n} ${n === 1 ? what.slice(0, -1) : what}`)))))
  const steps = h('div', {})
  const go = at => {
    stopRecording(); steps.replaceChildren(list(at)); scrollTo({ top: 0 })
    if (at < parts.length) return parts[at][3](() => between(at + 1))
    if (!planDone()) { mark(`plan:${dayKey()}`); addPoints(5); toast('Five extra points for today’s plan'); celebrate() }
    box.replaceChildren(h('h2', { lang: lang() }, tr('doneToday')), h('p', {}, 'Come back tomorrow for a new plan. If you still feel like it, go on with your lesson.'), h('div', { class: 'row' }, h('a', { class: 'btn', href: '#/' }, 'Back to learning')))
  }
  const between = at => {
    if (at >= parts.length) return go(at)
    steps.replaceChildren(list(at))
    const next = button(`Next: ${parts[at][0].toLowerCase()}`, () => go(at))
    box.replaceChildren(h('h2', { lang: lang() }, tr('good')), h('p', {}, `Part ${at} of ${parts.length} is done.`), h('div', { class: 'row' }, next)); next.focus({ preventScroll: true })
  }
  steps.append(list(0)); box.append(h('p', {}, 'Made for you today, from what you find difficult.'), button('Start', () => go(0)))
  top.append(steps, box, plan.say.length ? sayNote() : '')
  return top
}

// The say-aloud part of a lesson
export function lessonSay(lesson) {
  const box = h('div', { class: 'panel' })
  const start = () => sayRunner(box, sentencesOf(lesson).slice(0, 5), r => box.replaceChildren(h('h3', { lang: lang() }, tr('wellDone')), h('p', {}, `${r.right} of ${r.total} sentences were understood well.`), button('Once more', start, 'btn quiet')))
  box.append(h('h2', {}, 'Say the sentences of this lesson'), h('p', {}, 'Speak into your phone and see which words were understood.'), button('Start', start), sayNote())
  return box
}
