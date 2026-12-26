// Lessons somebody wrote just for the learner, and the duel of the week.
import { toTop } from '../motion.js'
import { h, de, button, icon, bar } from '../ui.js'
import { store, setMark, reviewWord } from '../store.js'
import { listWords, myLevel } from '../../data/index.js'
import { langOf } from '../script.js'
import { wordQuestions, toQuestion } from '../quiz.js'
import { runner } from '../question.js'
import { speak } from '../speech.js'
import { voiceUrls } from '../voice.js'
import { ownQuestion, weekPoints } from '../tasks.js'
import { wordTable } from './learn.js'

const ownDone = id => store.state.marks[`own:${id}`]
export function ownCards() {
  const list = store.work.lessons
  return list.length ? h('section', {}, h('h2', {}, 'Made for you'), h('ul', { class: 'list' }, list.map(l => h('li', {}, h('a', { href: `#/own/${l.id}` }, h('span', { class: 'stop-text' }, de(l.title, 'strong'), l.en && h('span', {}, l.en)), h('span', { class: ownDone(l.id) ? 'score ok' : 'score' }, ownDone(l.id) ? 'Done' : 'Start')))))) : null
}

export const voicePlayer = (path, bucket, label) => {
  const box = h('div', {}, h('p', { class: 'muted' }, 'Loading the recording …'))
  voiceUrls([path], bucket).then(([url]) => { if (!url) throw new Error('missing'); box.replaceChildren(h('audio', { controls: true, preload: 'metadata', src: url, 'aria-label': label })) })
    .catch(e => { console.warn('voice', e?.message); box.replaceChildren(h('p', { class: 'muted' }, 'The recording could not be loaded. Check the connection and open this page again.')) })
  return box
}

export function ownView(id) {
  const top = h('a', { class: 'back', href: '#/' }, icon('back'), 'Home'), l = store.work.lessons.find(x => x.id === id)
  if (!l) return h('div', {}, top, h('div', { class: 'panel' }, h('h1', {}, !store.user ? 'Sign in to see this lesson' : store.work.loaded === 'no' ? 'Loading …' : 'This lesson is not here'), h('a', { class: 'btn', href: store.user ? '#/' : '#/account' }, store.user ? 'Back to learning' : 'Sign in')))
  const words = listWords(l), level = myLevel(store.state.profile), body = h('div', {})
  const finish = score => {
    setMark(`own:${id}`, score)
    const home = h('a', { class: 'btn', href: '#/' }, 'Back to learning')
    body.replaceChildren(h('div', { class: 'panel' }, de(langOf(l.title) === 'mk' ? 'Готово!' : 'Geschafft!', 'h2'), h('p', {}, l.questions.length ? `${score} % right at the first try.` : 'You have finished this lesson.'), h('div', { class: 'row' }, home, button('Read it again', draw, 'btn quiet'))))
    home.focus({ preventScroll: true }); toTop()
  }
  const run = (questions, options) => { const panel = h('div', { class: 'panel' }); body.replaceChildren(panel); toTop(); runner(panel, questions, options) }
  const last = () => (l.questions.length ? run(l.questions.map(q => toQuestion(ownQuestion(q))), { onDone: r => finish(r.score) }) : finish(100))
  const draw = () => body.replaceChildren(...[
    (l.body || l.audio) && h('article', { class: 'text' }, l.audio && voicePlayer(l.audio, 'voices', 'Listen to the text'), l.body && h('div', { lang: langOf(l.body) }, l.body.split('\n').filter(Boolean).map(p => h('p', {}, p))), l.body && !l.audio && button('Read aloud', () => speak(l.body.split('\n')), 'btn quiet')),
    words.length > 0 && [h('h2', {}, 'Words'), wordTable(words)],
    h('div', { class: 'row' }, words.length > 0 ? button('Practise the words', () => run(wordQuestions(null, level, Math.random, words), { onEach: (q, ok) => reviewWord(q.wordId, ok), onDone: last })) : button(l.questions.length ? 'Answer the questions' : 'I have read it', last)),
  ].flat(3).filter(Boolean))
  draw()
  return h('div', {}, top, de(l.title, 'h1'), l.en && h('p', { class: 'muted' }, l.en), body)
}

export function duelCard() {
  return store.work.duels.map(duel => {
    const d = { ...duel, mine: weekPoints(store.state) } // the own points are fresher here than on the server
    const top = Math.max(d.mine, d.theirs, 1), gap = Math.abs(d.mine - d.theirs)
    const before = d.mine_before + d.theirs_before > 0 && (d.mine_before === d.theirs_before ? 'Last week ended in a draw.' : d.mine_before > d.theirs_before ? 'You won last week.' : `${d.rival} won last week.`)
    const line = (name, n) => h('div', { class: 'duel-line' }, h('span', {}, name), bar(n, top, `Points of ${name}`), h('strong', {}, String(n)))
    return h('section', { class: 'panel duel' }, h('h2', {}, `Duel with ${d.rival}`), line('You', d.mine), line(d.rival, d.theirs),
      h('p', {}, gap === 0 ? 'It is a draw so far. ' : `${d.mine > d.theirs ? 'You are' : `${d.rival} is`} ${gap} ${gap === 1 ? 'point' : 'points'} ahead this week. `, before), h('p', { class: 'muted fine' }, 'The points from Monday to Sunday count.'))
  })
}
