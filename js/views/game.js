// Flip cards and the der/die/das game.
import { h, de, button, icon, toast, word, pluralText, genderClass, latin } from '../ui.js'
import { store, reviewWord, keepWord, setMark, addPoints } from '../store.js'
import { levels, wordsOf, myWord, myLevel } from '../../data/index.js'
import { t as tr, lang } from '../lang.js'
import { due } from '../srs.js'
import { currentLesson } from '../topic.js'
import { ARTICLES as GENDERS } from '../quiz.js'
import { scoreGame, gameNouns } from '../game.js'
import { swipe, throwCard, celebrate } from '../motion.js'
import { cue, tap } from '../feel.js'
import { speakIcon } from './learn.js'

const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const collected = () => Object.keys(store.state.cards).map(myWord).filter(Boolean)
const levelWords = () => myLevel(store.state.profile).lessons.flatMap(wordsOf)
// While the page is shown, keys go to it; leaving the page ends that.
function keys(page, fn) {
  const on = e => { if (!page.isConnected) return document.removeEventListener('keydown', on); if (!e.target.closest?.('input, textarea')) fn(e) }
  document.addEventListener('keydown', on)
}

export function cardsView() {
  const cards = store.state.cards, mine = collected()
  const order = id => (due(cards).includes(id) ? -10 : 0) + (cards[id]?.box ?? 0) + Math.random()
  const deck = mine.length ? [...mine].sort((a, b) => order(a.id) - order(b.id)).slice(0, 20) : shuffle(wordsOf(currentLesson(store.state, levels)?.lesson ?? levels[0].lessons[0])).slice(0, 20)
  let at = 0, known = 0, again = 0, card = null
  const stage = h('div', { class: 'deck' }), count = h('p', { class: 'muted small deck-count', 'aria-live': 'polite' })
  const listen = h('div', { class: 'deck-listen' })
  const page = h('div', { class: 'cards-page' }, h('a', { class: 'back', href: '#/words' }, icon('back'), 'Words'), h('h1', {}, 'Flip cards'),
    h('p', { class: 'muted' }, mine.length ? 'Your words. Tap a card to turn it over, then swipe right if you knew it and left to see it again.' : 'Words from your current lesson. Tap a card to turn it over.'),
    count, stage, listen,
    h('div', { class: 'deck-buttons' }, button('Again', () => answer(false), 'btn quiet'), button('Know it', () => answer(true))))
  const flip = () => { if (!card || card.dataset.dragged) { if (card) card.dataset.dragged = ''; return } const on = card.classList.toggle('flipped'); card.setAttribute('aria-pressed', String(on)); card.querySelector('.face.front').setAttribute('aria-hidden', String(on)); card.querySelector('.face.back').setAttribute('aria-hidden', String(!on)); tap() }
  function show() {
    if (at >= deck.length) return end()
    const w = deck[at]
    count.textContent = `Card ${at + 1} of ${deck.length}`
    card = h('div', { class: 'flip-card', role: 'button', tabindex: '0', 'aria-pressed': 'false', 'data-no-lookup': '', onclick: flip, onkeydown: e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip() } } },
      h('div', { class: 'flip-inner' },
        h('div', { class: 'face front' }, h('p', { class: 'card-word' }, word(w)), latin(w.de), h('p', { class: 'muted small' }, 'Tap to turn over')),
        h('div', { class: 'face back', 'aria-hidden': 'true' }, h('p', { class: 'card-en' }, w.en), pluralText(w) && h('p', { class: 'muted' }, pluralText(w)), w.example && de(w.example, 'p', 'example'))))
    swipe(card, { onLeft: () => answer(false), onRight: () => answer(true) })
    stage.append(card); listen.replaceChildren(speakIcon(w.de, w))
    const now = card
    setTimeout(() => { if (now.isConnected) now.focus({ preventScroll: true }) })
  }
  function answer(ok) {
    if (!card || at >= deck.length) return
    const w = deck[at]
    if (store.state.cards[w.id]) reviewWord(w.id, ok); else if (!ok) keepWord(w.id)
    ok ? known++ : again++
    cue(ok ? 'right' : 'wrong'); tap()
    throwCard(card, ok ? 'right' : 'left'); card = null; at++; show()
  }
  function end() {
    count.textContent = ''; listen.replaceChildren()
    page.querySelector('.deck-buttons').remove()
    stage.replaceWith(h('div', { class: 'panel' }, h('h2', { lang: lang() }, tr(again ? 'keepGoing' : 'knewAll')),
      h('p', {}, `${known} known, ${again} to see again.${!mine.length && again ? ' Those are now in your word trainer.' : ''}`),
      h('div', { class: 'row' }, h('a', { class: 'btn', href: '#/cards', onclick: e => { e.preventDefault(); page.replaceWith(cardsView()) } }, 'Another round'), h('a', { class: 'btn quiet', href: '#/words' }, 'Word trainer'))))
    if (!again && known >= 5) celebrate()
  }
  keys(page, e => { if (e.key === 'ArrowRight') answer(true); if (e.key === 'ArrowLeft') answer(false) })
  if (!deck.length) return h('div', {}, h('h1', {}, 'Flip cards'), h('p', {}, 'No words yet.'))
  show()
  return page
}

const SIDES = [['left', 'ArrowLeft', '1'], ['up', 'ArrowUp', '2'], ['right', 'ArrowRight', '3']]
export function gameView() {
  const mk = lang() === 'mk', ARTICLES = GENDERS[lang()].map((a, i) => [a, ...SIDES[i]]), bestKey = mk ? 'game:best:mk' : 'game:best'
  const best = store.state.marks[bestKey]?.n ?? 0
  const page = h('div', { class: 'game-page' })
  const intro = () => page.replaceChildren(h('a', { class: 'back', href: '#/' }, icon('back'), 'Home'),
    h('h1', { lang: lang() }, tr('gameTitle')),
    h('p', { class: 'lead' }, mk ? 'All three mean one. You have 60 seconds to pick the right one for each word: swipe left for еден (masculine), up for една (feminine), right for едно (neuter), or tap the buttons.' : 'You have 60 seconds. Pick the article for each word: swipe left for der, up for die, right for das, or tap the buttons.'),
    h('p', { class: 'muted' }, best ? `Your best: ${best} points.` : 'Answer fast for extra points, and five in a row gives two more.'),
    button('Start the game', play, 'btn big'))
  function play() {
    const mine = gameNouns(collected()), pool = shuffle(mine.length >= 12 ? mine : gameNouns(levelWords()))
    const answers = [], wrong = new Map(), ends = Date.now() + 60_000
    let at = 0, card = null, shown = 0, timer = 0
    const left = h('span', { class: 'game-time', role: 'timer', 'aria-label': 'Seconds left' }, '60')
    const score = h('span', { class: 'game-score' }, '0 points')
    const verdict = h('p', { class: 'verdict', 'aria-live': 'polite' })
    const stage = h('div', { class: 'deck game-deck' })
    const pick = art => () => answer(art)
    page.replaceChildren(h('div', { class: 'game-top' }, left, score), h('div', { class: 'game-bar' }, h('i')), stage, verdict,
      h('div', { class: 'art-buttons' }, ARTICLES.map(([a, , , n]) => h('button', { type: 'button', class: `art-btn ${genderClass(a)}`, lang: lang(), 'aria-keyshortcuts': n, onclick: pick(a) }, a))))
    const bar = page.querySelector('.game-bar i')
    function next() {
      const w = pool[at++ % pool.length]
      card = h('div', { class: 'flip-card game-card', 'data-no-lookup': '' }, h('div', { class: 'face' }, h('p', { class: 'card-word', lang: lang() }, w.word), h('p', { class: 'muted small' }, w.en)))
      card.word = w
      swipe(card, Object.fromEntries(ARTICLES.map(([a, side]) => [`on${side[0].toUpperCase()}${side.slice(1)}`, pick(a)])))
      stage.append(card); shown = Date.now()
    }
    function answer(art) {
      if (!card) return
      const w = card.word, ok = w.article === art
      answers.push({ ok, ms: Date.now() - shown })
      if (!ok) wrong.set(w.de, w)
      verdict.className = `verdict ${ok ? 'ok' : 'no'}`
      verdict.replaceChildren(ok ? h('span', { lang: lang() }, tr('right')) : h('span', {}, 'It is ', mk ? h('span', { lang: 'mk', class: `word ${genderClass(w.article)}` }, `${w.article} ${w.word}`) : word(w)))
      cue(ok ? 'right' : 'wrong'); tap()
      score.textContent = `${scoreGame(answers).points} points`
      throwCard(card, ARTICLES.find(([a]) => a === art)[1]); card = null; next()
    }
    keys(page, e => { const a = ARTICLES.find(([, , k, n]) => e.key === k || e.key === n); if (a && card) { e.preventDefault(); answer(a[0]) } })
    const tick = () => {
      if (!page.isConnected) return clearInterval(timer)
      const ms = Math.max(0, ends - Date.now())
      left.textContent = String(Math.ceil(ms / 1000)); bar.style.transform = `scaleX(${ms / 60_000})`
      if (!ms) { clearInterval(timer); finish() }
    }
    timer = setInterval(tick, 100); next(); tick()
    function finish() {
      card = null
      const { points, best: run } = scoreGame(answers), right = answers.filter(a => a.ok).length
      const record = points > best && points > 0
      if (record) setMark(bestKey, points)
      if (right) addPoints(Math.min(5, Math.ceil(right / 4)))
      for (const w of wrong.values()) keepWord(w.id)
      page.replaceChildren(h('h1', { lang: lang() }, tr(record ? 'record' : 'timeUp')),
        h('p', { class: 'lead' }, `${points} points: ${right} of ${answers.length} right, ${run} in a row at best.`),
        wrong.size ? h('div', { class: 'panel' }, h('h2', {}, 'Practise these'), h('ul', { class: 'words' }, [...wrong.values()].map(w => h('li', {}, speakIcon(w.de, w), h('div', {}, h('p', {}, word(w)), h('p', {}, w.en))))),
          h('p', { class: 'muted small' }, 'They are in your word trainer now.')) : null,
        h('div', { class: 'row' }, button('Play again', play), h('a', { class: 'btn quiet', href: '#/' }, 'Home')))
      page.querySelector('h1').tabIndex = -1; page.querySelector('h1').focus({ preventScroll: true })
      if (record) celebrate({ big: true })
    }
  }
  intro()
  return page
}
