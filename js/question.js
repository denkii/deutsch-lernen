// One question on screen, and the runner that asks a list of them with instant feedback.
import { h, de, button, icon, bar } from './ui.js'
import { isRight, showAnswer } from './quiz.js'
import { diffWords } from './check.js'
import { speak } from './speech.js'
import { addPoints } from './store.js'
import { openTutor } from './views/tutor.js'
import { t as tr, lang, langName } from './lang.js'
import { isMk } from './script.js'
import { cue } from './feel.js'

const ASK = { gap: 'Fill the gap.', order: 'Put the words in order.', type: () => `Write it in ${langName()}.`, dict: 'Listen and write what you hear.', tf: () => tr('trueOrFalse') }
const askOf = q => q.ask ?? (typeof ASK[q.type] === 'function' ? ASK[q.type]() : ASK[q.type])
const LETTERS = { de: ['ä', 'ö', 'ü', 'ß'], mk: ['ѓ', 'ж', 'ѕ', 'ј', 'љ', 'њ', 'ќ', 'ч', 'џ', 'ш'] }
const englishPrompt = q => q.type === 'order' || q.type === 'type' || (q.wordId && q.ask?.startsWith('How'))

function letters(input, id) {
  return h('div', { class: 'letters', 'aria-label': `${langName(id)} letters` }, LETTERS[id].map(c => button(c, () => {
    const at = input.selectionStart ?? input.value.length
    input.setRangeText(c, at, input.selectionEnd ?? at, 'end')
    input.dispatchEvent(new Event('input', { bubbles: true })); input.focus()
  }, 'letter')))
}

function choices(options, onPick, initial) {
  const all = options.map(([value, label]) => {
    const b = h('button', { type: 'button', class: 'choice', 'aria-pressed': String(initial === value), onclick: () => {
      all.forEach(x => x.setAttribute('aria-pressed', String(x === b))); onPick(value)
    } }, label)
    b.dataset.value = value
    return b
  })
  return { el: h('div', { class: 'choices' }, all), mark(right) { for (const b of all) { b.disabled = true; if (b.dataset.value === right) b.classList.add('right'); else if (b.getAttribute('aria-pressed') === 'true') b.classList.add('wrong') } } }
}

function puzzle(q, onInput, initial) {
  const used = []
  if (initial) for (const w of initial.split(' ')) { const i = q.tokens.findIndex((t, n) => t === w && !used.includes(n)); if (i >= 0) used.push(i) }
  const line = h('div', { class: 'line', 'aria-label': 'Your sentence', 'aria-live': 'polite' }), pool = h('div', { class: 'pool' })
  let locked = false
  const draw = () => {
    line.replaceChildren(...used.map((i, n) => h('button', { type: 'button', class: 'token', lang: lang(), disabled: locked, 'aria-label': `Remove ${q.tokens[i]}`, onclick: () => { used.splice(n, 1); change() } }, q.tokens[i])))
    pool.replaceChildren(...q.tokens.map((t, i) => h('button', { type: 'button', class: 'token', lang: lang(), disabled: locked || used.includes(i), onclick: () => { used.push(i); change(); pool.querySelector('button:not(:disabled)')?.focus() } }, t)))
  }
  const change = () => { draw(); onInput(used.map(i => q.tokens[i]).join(' ')) }
  draw()
  return { el: h('div', {}, line, pool), mark() { locked = true; draw() } }
}

// onInput gets the current answer. Returns the element and a function that shows the solution.
export function field(q, onInput, { initial, onEnter } = {}) {
  let part
  if (q.type === 'mc') part = choices(q.options.map(o => [o, de(o)]), onInput, initial)
  else if (q.type === 'tf') part = choices([['true', de(tr('true'))], ['false', de(tr('false'))]], onInput, initial)
  else if (q.type === 'order') part = puzzle(q, onInput, initial)
  else {
    const id = isMk(q.answer) ? 'mk' : 'de'
    const input = h('input', { type: 'text', class: 'answer', lang: id, 'aria-label': 'Your answer', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', value: initial,
      oninput: e => onInput(e.target.value), onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); onEnter?.() } } })
    part = { el: h('div', {}, input, letters(input, id), id === 'mk' && !q.cyrillic && h('p', { class: 'muted fine' }, 'Latin letters count as well: čaj or chaj for чај.')), mark(right, ok) { input.readOnly = true; input.classList.add(ok ? 'right' : 'wrong') }, input }
  }
  const prompt = q.type === 'dict'
    ? h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn quiet', onclick: () => speak(q.answer) }, icon('sound'), 'Play'), button('Play slowly', () => speak(q.answer, 0.65), 'btn quiet'))
    : h('p', { class: 'prompt', lang: englishPrompt(q) || q.cyrillic || (lang() === 'mk' && !isMk(q.prompt)) ? 'en' : lang() }, q.prompt.split('___').flatMap((t, i) => i ? [h('span', { class: 'gap', role: 'img', 'aria-label': 'gap' }), t] : [t]))
  const ask = askOf(q)
  return { el: h('div', { class: 'question' }, ask && h('p', { class: 'ask' }, ask), prompt, part.el), mark: ok => part.mark(String(q.answer), ok), input: part.input }
}

function solution(q, given, ok) {
  if (q.type === 'dict' && !ok) return h('p', { lang: lang() }, diffWords(given, q.answer).flatMap(w => [w.ok ? w.word : h('strong', { class: 'missed' }, w.word), ' ']))
  if (ok && (q.type === 'mc' || q.type === 'tf')) return null
  return de(showAnswer(q, q.answer), 'p', 'solution')
}

// Asks every question once; wrong ones come back at the end until they are right.
export function runner(box, questions, { onEach, onDone, points = true }) {
  const queue = questions.map(q => ({ q, first: true }))
  let right = 0, done = 0
  const next = () => {
    const item = queue.shift()
    if (!item) return onDone({ right, total: questions.length, score: Math.round((right / questions.length) * 100) })
    const { q, first } = item
    let given, answered = false
    const check = () => {
      if (answered || given === undefined || given === '') return
      answered = true
      const ok = isRight(q, given)
      f.mark(ok); cue(ok ? 'right' : 'wrong')
      if (first) { onEach?.(q, ok); if (ok) right++ }
      if (ok) { done++; if (first && points) addPoints(1) } else queue.push({ q, first: false })
      const go = button(queue.length ? 'Next' : 'Finish', next)
      foot.replaceChildren(h('div', { class: `feedback ${ok ? 'ok' : 'no'}` },
        h('p', { class: 'verdict' }, icon(ok ? 'ok' : 'no'), ok ? de(tr('right')) : 'Not quite. The answer is:'),
        solution(q, given, ok), q.why && h('p', { class: 'why' }, q.why),
        h('div', { class: 'row' }, go, (q.say || ['order', 'type', 'dict'].includes(q.type)) && h('button', { type: 'button', class: 'btn quiet sound', onclick: () => speak(q.say ?? q.answer) }, icon('sound'), 'Listen'),
          !ok && h('button', { type: 'button', class: 'btn quiet', onclick: () => openTutor({ as: 'ask', sendNow: true, text: `Exercise: "${q.prompt || 'dictation'}"\nI answered: "${showAnswer(q, given)}"\nRight: "${showAnswer(q, q.answer)}"\nWhy is my answer wrong?` }) }, icon('chat'), 'Explain'))))
      progress.replaceWith(progress = bar(done, questions.length, 'Questions done'))
      go.focus({ preventScroll: true }); foot.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    }
    const checkBtn = button('Check', check)
    checkBtn.disabled = true
    const instant = q.type === 'mc' || q.type === 'tf'
    const f = field(q, v => { given = v; checkBtn.disabled = !v; if (instant) check() }, { onEnter: check })
    let progress = bar(done, questions.length, 'Questions done')
    const foot = h('div', { class: 'foot', 'aria-live': 'polite' }, !instant && checkBtn)
    box.replaceChildren(progress, h('p', { class: 'count' }, first ? `Question ${questions.length - queue.filter(i => i.first).length} of ${questions.length}` : 'Once more'), f.el, foot)
    if (q.type === 'dict') speak(q.answer)
    if (matchMedia('(pointer: fine)').matches) (f.input ?? f.el.querySelector('button'))?.focus({ preventScroll: true })
  }
  next()
}
