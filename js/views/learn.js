// Home, level overview, lessons and word review.
import { h, de, button, icon, word, pluralText, bar, sign, ring, latin, genderClass } from '../ui.js'
import { STEPS, levels, levelById, lessonById, levelIdOf, wordsOf, myWord, myLevel as levelFor, course, listWords, placement } from '../../data/index.js'
import { t as tr, lang, langName, talkAbout, levelLabel, COURSES } from '../lang.js'
import { store, setStep, stepScore, reviewWord, setNote, setProfile, setCourse, addPoints, myStyle } from '../store.js'
import { pointsOn, streak, dayKey } from '../state.js'
import { due } from '../srs.js'
import { toQuestion, wordQuestions, reviewQuestion, wordGroups, suggestLevel, dictation, ARTICLES } from '../quiz.js'
import { runner } from '../question.js'
import { speak, hasVoice, canSay } from '../speech.js'
import { stepsDone, nextStep as nextOf, weekDots, weekPoints } from '../tasks.js'
import { myTasks } from './tasks.js'
import { planCard, lessonSay } from './speak.js'
import { ownCards, duelCard } from './own.js'
import { playWord, prepare } from '../voice.js'
import { openTutor, tutorAbout } from './tutor.js'
import { celebrate, countUp, dropBar, page, toTop } from '../motion.js'
import { lessonTopic } from '../topic.js'

const doneSteps = lesson => stepsDone(store.state.steps, lesson.id)
export const levelPassed = level => (stepScore(`${level.id}/test`) ?? 0) >= 60
const levelOf = lesson => levelById(levelIdOf(lesson.id))
const go = path => { location.hash = path }
const listenBtn = (text, label = 'Listen', rate) => h('button', { type: 'button', class: 'btn quiet sound', onclick: () => speak(text, rate) }, icon('sound'), label)
export const speakIcon = (text, w = {}) => (!w.audio && !canSay(text) ? '' : h('button', { type: 'button', class: `icon-btn ${w.audio ? '' : 'sound'}`, 'aria-label': `Listen: ${text}`, onclick: () => playWord(w, () => speak(text)) }, icon('sound')))
const voiceNote = () => (hasVoice() ? null : lang() === 'mk' ? h('p', { class: 'note voice-note calm' }, 'There is no sound for Macedonian on this device yet. The line in Latin letters shows how a word is said: ž as in pleasure, č as in chair, š as in shop, c as in cats, j as in yes.') : h('p', { class: 'note voice-note' }, `This device has no ${langName()} voice yet. Add one in its language or text-to-speech settings to hear the texts.`))

function nextLesson(level) { return level.lessons.find(l => doneSteps(l) < STEPS.length) }
const nextStep = lesson => nextOf(store.state.steps, lesson.id)
const myLevel = () => levelFor(store.state.profile)

export function home() {
  const level = myLevel(), lesson = nextLesson(level)
  const hour = new Date().getHours(), hello = tr(hour < 11 ? 'morning' : hour < 18 ? 'day' : 'evening')
  const name = store.state.profile.name
  const today = pointsOn(store.state, dayKey()), goal = store.state.profile.goal, left = goal - today
  const waiting = due(store.state.cards).filter(myWord).length
  const started = Object.keys(store.state.steps).some(k => k.startsWith('mk-') === (course === 'mk'))
  const mark = document.querySelector('.brand .logo')?.cloneNode(true)
  // Everybody can put these in their own order and hide some of them, on the page "Make it yours".
  const cards = {
    today: () => todayCard(today, goal),
    continue: () => [continueCard(level, lesson), !started && course === 'de' && h('p', {}, h('a', { class: 'btn quiet', href: '#/placement' }, 'Find my level'))],
    quick: () => quickLinks(waiting),
    plan: () => planCard(),
    levels: () => [duelCard(), ownCards(), h('section', {}, h('h2', {}, 'All levels'), h('div', { class: 'signs rail' }, levels.map(l => sign(l.name, l.title, { href: `#/level/${l.id}`, tag: 'h3', cls: l === level ? 'current' : 'side', done: levelPassed(l), label: `${l.name} ${l.title}: ${l.en}${levelPassed(l) ? ', finished' : ''}` }))))],
  }
  return h('div', { class: 'home' },
    mark && h('p', { class: 'home-brand', 'aria-hidden': 'true' }, mark, 'D Learning'),
    courseSwitch(),
    h('h1', { lang: lang(), class: 'hello' }, name ? `${hello}, ${name}!` : `${hello}!`),
    h('p', { class: 'muted lead' }, left > 0 ? `${left} more ${left === 1 ? 'point' : 'points'} and today’s goal is done.` : ['Today’s goal is done. ', de(tr('nice'))]),
    myTasks(),
    myStyle().home.map(id => cards[id]()))
}

// Which language is being learned. Each course keeps its own lessons and words; points and the streak count for both.
function courseSwitch() {
  const bar = h('div', { class: 'courses', role: 'group', 'aria-label': 'Course' }, Object.entries(COURSES).map(([id, c]) => h('button', { type: 'button', 'aria-pressed': String(id === course), onclick: () => { if (id === course) return; setCourse(id); document.querySelector('.courses [aria-pressed=true]')?.focus({ preventScroll: true }) } },
    h('strong', { lang: id }, c.own), h('span', { class: 'small' }, c.name))))
  dropBar(bar, 'courses')
  return bar
}

// The coloured card: points of today as a ring, the streak and the week.
function todayCard(today, goal) {
  const shown = ring(today, goal, 'Points today', `of ${goal} points`)
  if (page.opening) countUp(shown.querySelector('.ring-n'), today)
  const days = streak(store.state), week = weekDots(store.state), n = weekPoints(store.state), weekGoal = store.work.goal ?? goal * 5
  return h('section', { class: 'today-card', 'aria-label': 'Today' },
    h('i', { class: 'shine', 'aria-hidden': 'true' }), shown,
    h('div', { class: 'today-side' },
      h('p', { class: 'streak' }, icon('flame'), days ? `${days}-day streak` : 'Start a streak today'),
      h('ol', { class: 'dots', 'aria-label': 'This week' }, week.map(d => h('li', { class: [d.done && 'done', d.today && 'now'].filter(Boolean).join(' ') },
        h('span', { 'aria-hidden': 'true' }, d.label), h('span', { class: 'sr' }, `${d.name}: ${d.done ? 'learned' : d.future ? 'still to come' : 'no points'}`)))),
      h('p', { class: 'week-line' }, `${n} of ${weekGoal} points this week`)))
}

// The lesson she is on, as one big link; it turns into the lesson page when opened.
function continueCard(level, lesson) {
  if (!lesson) {
    const passed = levelPassed(level)
    return h('a', { class: 'continue', href: passed ? '#/progress' : `#/test/level/${level.id}` }, h('span', { class: 'continue-text' },
      h('span', { class: 'muted small' }, `All lessons of ${level.name} done`), h('strong', { class: 'continue-title' }, passed ? 'Level finished' : 'Time for the level test'),
      h('span', { class: 'muted small' }, passed ? 'Choose the next level below.' : 'Pass it to finish the level.')), h('span', { class: 'play', 'aria-hidden': 'true' }, icon('play')))
  }
  const n = level.lessons.indexOf(lesson) + 1, next = nextStep(lesson), stepName = STEPS.find(([s]) => s === next)?.[1] ?? ''
  return h('a', { class: 'continue', href: `#/lesson/${lesson.id}/${next}`, style: 'view-transition-name: lesson-card' },
    h('span', { class: 'continue-text' },
      h('span', { class: 'muted small' }, `${doneSteps(lesson) ? 'Continue with' : 'Start'} ${level.name}, lesson ${n} of ${level.lessons.length}`),
      h('strong', { class: 'continue-title', lang: lang() }, lesson.title),
      h('span', { class: 'muted small' }, `${lesson.en}. Next: ${stepName.toLowerCase()}`),
      h('span', { class: 'segs', 'aria-hidden': 'true' }, STEPS.map(([s]) => h('i', { class: store.state.steps[`${lesson.id}/${s}`] ? 'on' : '' })))),
    h('span', { class: 'play', 'aria-hidden': 'true' }, icon('play')))
}

function quickLinks(waiting) {
  const tile = (href, ic, label, under) => h('a', { class: 'quick', href }, h('span', { class: 'quick-icon' }, icon(ic)), h('span', {}, h('strong', {}, label), h('span', { class: 'muted small' }, under)))
  return h('nav', { class: 'quicks', 'aria-label': 'Practice' },
    tile('#/words', 'words', 'Review', waiting ? `${waiting} ${waiting === 1 ? 'word' : 'words'} due` : 'All caught up'),
    tile('#/call', 'phone', 'Call the tutor', `Speak ${langName()} out loud`),
    tile('#/speak', 'mic', 'Speak', 'Sentences to say'),
    tile('#/game', 'spark', tr('game'), '60-second game'))
}

export function levelView(id) {
  const level = levelById(id)
  if (!level) return null
  const mine = myLevel().id === id
  // The road is drawn up to the first lesson that is still open.
  const next = level.lessons.indexOf(nextLesson(level)), at = next < 0 ? level.lessons.length : next, going = mine || level.lessons.some(l => doneSteps(l))
  return h('div', {},
    h('a', { class: 'back', href: '#/' }, icon('back'), 'All levels'),
    h('header', { class: 'level-head' }, sign(level.name, level.title, { tag: 'h1', done: levelPassed(level) }),
      h('div', {}, h('p', {}, level.can), mine ? h('p', { class: 'muted' }, 'This is your level.') : button('Make this my level', () => { setProfile(level.course === 'mk' ? { levelMk: id } : { level: id }); go('#/') }, 'btn quiet'))),
    h('ol', { class: 'route', style: `--n:${level.lessons.length}` }, level.lessons.map((l, i) => {
      const n = doneSteps(l), here = going && i === at
      return h('li', { class: [n === STEPS.length ? 'full' : n ? 'part' : '', i < at ? 'walked' : here ? 'here' : ''].join(' ').trim(), style: `--i:${i}` }, h('a', { href: `#/lesson/${l.id}/${nextStep(l)}`, 'aria-current': here ? 'step' : undefined },
        h('span', { class: 'stop' }, n === STEPS.length ? icon('ok') : String(i + 1)), h('span', { class: 'stop-text' }, de(l.title, 'strong'), h('span', {}, l.en)), h('span', { class: 'muted' }, n ? `${n} of ${STEPS.length}` : '')))
    })),
    h('section', { class: 'panel' }, h('h2', {}, `Level test ${levelLabel(level)}`), h('p', {}, 'Reading, listening, vocabulary and grammar, plus an optional writing task. You pass with 60 %.'), h('a', { class: 'btn', href: `#/test/level/${id}` }, 'Take the level test')))
}

export function lessonView(id, step) {
  const lesson = lessonById(id)
  if (!lesson || !STEPS.some(([s]) => s === step)) return null
  const level = levelOf(lesson), at = STEPS.findIndex(([s]) => s === step)
  const body = h('div', { class: 'step' })
  const tabs = h('nav', { class: 'steps', 'aria-label': 'Lesson steps' })
  const moveDrop = dropBar(tabs, 'steps')
  const drawTabs = () => tabs.replaceChildren(...STEPS.map(([s, label]) => {
    const done = stepScore(`${id}/${s}`) !== undefined
    return h('a', { href: `#/lesson/${id}/${s}`, class: done ? 'done' : '', 'aria-current': s === step ? 'step' : undefined }, done && icon('ok'), label, done && h('span', { class: 'sr' }, ' (done)'))
  }))
  const finish = (score, text) => {
    setStep(`${id}/${step}`, score); drawTabs(); moveDrop()
    const next = STEPS[at + 1], done = doneSteps(lesson) === STEPS.length
    const link = next ? h('a', { class: 'btn', href: `#/lesson/${id}/${next[0]}` }, `Continue with ${next[1].toLowerCase()}`) : h('a', { class: 'btn', href: `#/test/lesson/${id}` }, 'Take the lesson test')
    body.replaceChildren(h('div', { class: 'panel end' }, done && sign(lesson.title, lesson.en, { tag: 'p', cls: 'finish', done: true }), h('h2', { lang: lang() }, tr(done ? 'lessonDone' : score >= 80 ? 'veryGood' : 'done')), h('p', {}, text),
      h('div', { class: 'row' }, link, button('Repeat this step', draw, 'btn quiet'))))
    link.focus({ preventScroll: true }); toTop()
    if (done || score >= 80) celebrate({ big: done })
  }
  const quiz = (questions, onEach) => { const box = h('div', { class: 'panel' }); runner(box, questions, { onEach, onDone: r => finish(r.score, `${r.right} of ${r.total} right at the first try.`) }); return box }
  const draw = () => body.replaceChildren(...PARTS[step](lesson, level, { finish, quiz, body }).filter(Boolean))
  tutorAbout({ name: lesson.title, level: level.id, topic: lessonTopic(lesson, level, STEPS[at][1]) })
  drawTabs(); draw()
  return h('div', {}, h('a', { class: 'back', href: `#/level/${level.id}` }, icon('back'), `${level.name} lessons`), h('header', { class: 'lesson-head', style: 'view-transition-name: lesson-card' }, de(lesson.title, 'h1'), h('p', { class: 'muted' }, lesson.en)), tabs, h('p', { class: 'muted fine tap-hint' }, `Tip: tap any ${langName()} word to see what it means.`), body)
}

export const wordTable = words => prepare(words) ?? [h('p', { class: 'legend' }, ARTICLES[words[0]?.lang ?? 'de'].map(a => h('span', { lang: words[0]?.lang ?? 'de', class: genderClass(a) }, a)), words[0]?.lang === 'mk' ? ' (one): masculine, feminine and neuter have their own colours.' : ' Each gender has its own colour.'),
  h('ul', { class: 'words' }, words.map(w => h('li', {}, speakIcon(w.de, w), h('div', {}, h('p', {}, word(w), h('span', { class: 'muted' }, ` ${pluralText(w)}`)), latin(w.de), h('p', {}, w.en), w.example && de(w.example, 'p', 'example')))))]

// A word list somebody made for the learner; its words join the word trainer.
export function listView(id) {
  const list = store.work.lists.find(l => l.id === id)
  if (!list) return null
  const words = listWords(list), box = h('div', {})
  const start = () => {
    const panel = h('div', { class: 'panel' })
    box.replaceChildren(panel); toTop()
    runner(panel, wordQuestions(null, myLevel(), Math.random, words), {
      onEach: (q, ok) => reviewWord(q.wordId, ok),
      onDone: r => panel.replaceChildren(h('h2', { lang: lang() }, tr('wellDone')), h('p', {}, `${r.right} of ${r.total} right at the first try. The words are now in your word trainer.`), h('div', { class: 'row' }, h('a', { class: 'btn', href: '#/' }, 'Back to learning'), button('Practise again', start, 'btn quiet'))),
    })
  }
  box.append(...[h('p', {}, `${hasVoice() ? 'Listen to each word' : 'Read each word'} and say it aloud. Then practise: every word goes into your word trainer.`), voiceNote(), ...wordTable(words), button('Practise these words', start)].filter(Boolean))
  return h('div', {}, h('a', { class: 'back', href: '#/' }, icon('back'), 'Home'), h('h1', {}, list.title), box)
}

const PARTS = {
  words(lesson, level, { finish }) {
    const words = wordsOf(lesson), groups = wordGroups(words), card = w => store.state.cards[w.id]
    const learned = g => g.every(card), open = () => groups.findIndex(g => !learned(g))
    const box = h('div', {}), many = groups.length > 1
    const show = at => {
      const pick = many && h('nav', { class: 'chips', 'aria-label': 'Word groups' }, groups.map((g, i) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(i === at), onclick: () => show(i) }, learned(g) && icon('ok'), `Group ${i + 1}`, learned(g) && h('span', { class: 'sr' }, ' (learned)'))))
      box.replaceChildren(...[h('p', {}, many ? `${words.length} words in ${groups.length} groups. One group a day is a good pace. Listen to each word, say it aloud, then practise.` : `${hasVoice() ? 'Listen to each word' : 'Read each word'} and say it aloud. Then practise: every word goes into your word trainer.`), voiceNote(), pick, ...wordTable(groups[at]),
        button(many ? `Practise group ${at + 1}` : 'Practise these words', () => practise(at))].filter(Boolean))
    }
    const practise = at => {
      const panel = h('div', { class: 'panel' })
      box.replaceChildren(panel); toTop()
      runner(panel, wordQuestions(lesson, level, Math.random, groups[at]), { onEach: (q, ok) => reviewWord(q.wordId, ok), onDone: r => {
        const next = open(), text = `${r.right} of ${r.total} right at the first try.`
        if (next < 0) return finish(many ? Math.round((words.filter(w => card(w).box > 0).length / words.length) * 100) : r.score, text)
        const go = button(`Continue with group ${next + 1}`, () => { show(next); toTop() })
        panel.replaceChildren(h('h2', { lang: lang() }, tr('wellDone')), h('p', {}, `${text} The words are now in your word trainer.`), h('div', { class: 'row' }, go, h('a', { class: 'btn quiet', href: '#/' }, 'Enough for today')))
        go.focus({ preventScroll: true })
      } })
    }
    show(Math.max(0, open()))
    return [box]
  },
  grammar(lesson, level, { finish }) {
    const g = lesson.grammar
    return [h('h2', {}, g.t), g.p.map(t => h('p', {}, t)),
      h('div', { class: 'table', tabindex: '0', role: 'region', 'aria-label': g.t }, h('table', {}, h('thead', {}, h('tr', {}, g.tab[0].map(c => h('th', { scope: 'col' }, c)))), h('tbody', {}, g.tab.slice(1).map(r => h('tr', {}, r.map((c, i) => h(i ? 'td' : 'th', i ? {} : { scope: 'row' }, c))))))),
      h('ul', { class: 'examples' }, g.eg.map(([d, e]) => h('li', {}, speakIcon(d), h('div', {}, de(d, 'p'), latin(d), h('p', { class: 'muted' }, e))))),
      h('div', { class: 'row' }, button('Got it', () => finish(100, 'Now try the grammar in a few exercises.')), tutorBtn('Explain it differently', { as: 'ask', text: `Explain "${g.t}" in other, simpler words.`, sendNow: true }))].flat()
  },
  practice: (lesson, level, { quiz }) => [quiz(lesson.ex.map(q => toQuestion(q)))],
  reading: (lesson, level, { quiz }) => [textPanel(lesson.read.t, lesson.read.x), quiz(lesson.read.q.map(q => toQuestion(q)))],
  listening: (lesson, level, { quiz }) => [voiceNote(), audioPanel(lesson.listen.x), quiz([...lesson.listen.q.map(q => toQuestion(q)), dictation(lesson.dict, hasVoice())])],
  writing: (lesson, level, { finish }) => writing(`${lesson.id}/writing`, lesson.write, () => { if (stepScore(`${lesson.id}/writing`) === undefined) addPoints(3); finish(100, 'Your text is saved. You can come back and improve it.') }),
  speaking(lesson, level, { finish }) {
    return [lessonSay(lesson), h('h2', {}, 'Now in your own words'), h('p', {}, 'Answer each question aloud, in full sentences. Speak slowly; nobody is listening but you.'), voiceNote(),
      h('ul', { class: 'examples' }, lesson.speak.p.map(p => h('li', {}, speakIcon(p), de(p, 'p')))), example(lesson.speak.m), h('p', { class: 'muted' }, `${hasVoice() ? 'Listen to' : 'Read'} the example, then say your own version again.`),
      h('div', { class: 'row' }, button('I have said it aloud', () => { if (stepScore(`${lesson.id}/speaking`) === undefined) addPoints(3); finish(100, 'Speaking a little every day helps most.') }), tutorBtn('Talk about it with the tutor', { as: 'talk', text: talkAbout(lesson.title), sendNow: true }))]
  },
}

export const textPanel = (title, text) => h('article', { class: 'text', lang: lang() }, h('h2', {}, title), text.split('\n').map(p => h('p', {}, p)), h('div', { lang: 'en' }, listenBtn(text.split('\n'), 'Read aloud')), lang() === 'mk' && h('details', { lang: 'en' }, h('summary', {}, 'Show it in Latin letters'), text.split('\n').map(p => latin(p))))

export function audioPanel(lines, { transcript = true } = {}) {
  return h('div', { class: 'text' }, h('h2', {}, `${hasVoice() ? 'Listen to' : 'Read'} the conversation`), h('p', { class: 'muted' }, hasVoice() ? 'Listen twice before you answer.' : 'Open the text and read it twice before you answer.'),
    h('div', { class: 'row' }, listenBtn(lines, 'Play'), listenBtn(lines, 'Play slowly', 0.7)),
    (transcript || !hasVoice()) && h('details', { open: !hasVoice() }, h('summary', {}, 'Show the text'), lines.map(l => h('p', { lang: lang() }, h('strong', {}, l.slice(0, 2)), l.slice(2)))))
}
const tutorBtn = (label, what) => h('button', { type: 'button', class: 'btn quiet', onclick: () => openTutor(what) }, icon('chat'), label)
const example = text => h('details', {}, h('summary', {}, 'Show an example answer'), de(text, 'p'), h('p', {}, listenBtn(text)))

function writing(key, task, onDone) {
  const count = h('p', { class: 'muted' }), done = button('Finish', onDone)
  const update = v => { const n = v.trim() ? v.trim().split(/\s+/).length : 0; count.textContent = `${n} ${n === 1 ? 'word' : 'words'}, saved automatically`; done.disabled = n < 5 }
  let timer
  const area = h('textarea', { rows: '9', lang: lang(), spellcheck: 'true', 'aria-label': 'Your text', oninput: e => { update(e.target.value); clearTimeout(timer); timer = setTimeout(() => setNote(key, area.value), 600) }, onblur: () => { if (area.value !== (store.state.notes[key]?.text ?? '')) setNote(key, area.value) } })
  area.value = store.state.notes[key]?.text ?? ''
  update(area.value)
  return [de(task.de, 'h2', 'task'), h('p', {}, 'Write about these points, then tick what you have covered:'), h('ul', { class: 'checks' }, task.pts.map(p => h('li', {}, h('label', {}, h('input', { type: 'checkbox' }), p)))), area, count, example(task.m), h('div', { class: 'row' }, done, h('button', { type: 'button', class: 'btn quiet', onclick: () => openTutor({ as: 'check', text: area.value }) }, icon('chat'), 'Check it with the tutor'))]
}

// The next words as a small pile of cards. Short words, so they fit.
function pile(ids) {
  const some = ids.map(myWord).filter(w => w && (w.word ?? w.de).length <= 8).slice(0, 3)
  return some.length < 3 ? null : h('div', { class: 'pile', 'aria-hidden': 'true' }, some.map(w => h('span', { lang: w.lang ?? 'de', class: w.article && !w.pluralOnly ? genderClass(w.article) : '' }, w.word ?? w.de)))
}

export function wordsView() {
  const all = Object.keys(store.state.cards).filter(myWord)
  const waiting = due(store.state.cards).filter(myWord)
  const box = h('div', {})
  const start = ids => {
    const panel = h('div', { class: 'panel' })
    box.replaceChildren(panel)
    const list = ids.slice(0, 20)
    runner(panel, list.map(id => reviewQuestion(myWord(id), levelById(levelIdOf(id)) ?? myLevel(), store.state.cards[id].box)), {
      onEach: (q, ok) => reviewWord(q.wordId, ok),
      onDone: r => { const more = due(store.state.cards).filter(myWord).length
        panel.replaceChildren(h('h2', { lang: lang() }, tr('wellDone')), h('p', {}, `${r.right} of ${r.total} right at the first try.`), h('div', { class: 'row' }, more ? button(`Review ${Math.min(20, more)} more`, () => start(due(store.state.cards).filter(myWord))) : h('a', { class: 'btn', href: '#/' }, 'Back to learning'))) },
    })
  }
  prepare(all.map(myWord))
  const strong = all.filter(id => store.state.cards[id].box >= 4).length
  box.append(all.length
    ? h('div', {}, h('div', { class: 'panel due' }, waiting.length > 0 && pile(waiting), h('h2', {}, waiting.length ? `${waiting.length} to review now` : 'Nothing to review right now'), h('p', {}, `${all.length} words collected, ${strong} of them known well.`),
      waiting.length ? button(`Review ${Math.min(20, waiting.length)} words`, () => start(waiting)) : button('Practise the hardest words', () => start([...all].sort((a, b) => store.state.cards[a].box - store.state.cards[b].box)), 'btn quiet')),
    h('h2', {}, 'My words'), h('ul', { class: 'words' }, all.map(myWord).sort((a, b) => (a.word ?? a.de).localeCompare(b.word ?? b.de, lang())).map(w => h('li', {}, speakIcon(w.de, w), h('div', {}, h('p', {}, word(w), h('span', { class: 'muted' }, ` ${pluralText(w)}`)), h('p', {}, w.en))))))
    : h('div', { class: 'panel' }, h('h2', {}, 'No words yet'), h('p', {}, 'Finish the words step of a lesson and its words appear here. The app brings each word back just before you would forget it.'), h('a', { class: 'btn', href: '#/' }, 'Go to my lesson')))
  return h('div', {}, h('h1', {}, 'Word trainer'),
    h('a', { class: 'search-link', href: '#/search' }, icon('search'), h('span', {}, 'Search all words')),
    h('div', { class: 'row word-tools' }, h('a', { class: 'btn quiet', href: '#/cards' }, 'Flip cards'), h('a', { class: 'btn quiet', href: '#/game', lang: lang() }, tr('game'))), box)
}

export function placementView() {
  const box = h('div', { class: 'panel' })
  const right = {}
  let i = 0
  const show = () => {
    const [level, ...raw] = placement[i], q = toQuestion(raw)
    const answer = v => { if (v === q.answer) right[level] = (right[level] ?? 0) + 1; i++; if (i % 3 === 0 && ((right[level] ?? 0) < 2 || i === placement.length)) return end(); show() }
    box.replaceChildren(h('p', { class: 'count' }, `Question ${i + 1}`), h('p', { class: 'prompt', lang: lang() }, q.prompt.split('___').flatMap((t, n) => n ? [h('span', { class: 'gap', role: 'img', 'aria-label': 'gap' }), t] : [t])),
      h('div', { class: 'choices' }, q.options.map(o => button(de(o), () => answer(o), 'choice'))), button("I don't know", () => answer(null), 'btn quiet'))
    box.querySelector('.choice').focus({ preventScroll: true })
  }
  const end = () => {
    const level = levelById(suggestLevel(right))
    box.replaceChildren(h('h2', {}, `Start with ${level.name}`), h('p', {}, level.can), h('div', { class: 'row' }, button(`Start ${level.name}`, () => { setProfile({ level: level.id }); go('#/') }), h('a', { class: 'btn quiet', href: '#/' }, 'Choose myself')))
  }
  box.append(h('p', {}, 'The questions get harder. The test stops when they become too difficult, so it takes only a few minutes. Do not guess.'), button('Start', show))
  return h('div', {}, h('a', { class: 'back', href: '#/' }, icon('back'), 'Home'), h('h1', {}, 'Find my level'), box)
}
