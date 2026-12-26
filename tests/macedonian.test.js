import test from 'node:test'
import assert from 'node:assert/strict'
import { isMk, langOf, toLatin, withThe } from '../js/script.js'
import { same, diffWords } from '../js/check.js'
import * as data from '../data/index.js'
import { wordQuestions, reviewQuestion, lessonTest, showAnswer, toQuestion, shuffle } from '../js/quiz.js'
import { findWord, searchWords } from '../js/lookup.js'
import { todayPlan, planReady } from '../js/plan.js'
import { currentLesson } from '../js/topic.js'
import { emptyState } from '../js/state.js'
import { t } from '../js/lang.js'

const mk = (fn) => () => { data.useCourse('mk'); try { return fn() } finally { data.useCourse('de') } }

test('the script tells the language', () => {
  assert.equal(langOf('Јас сум Ана.'), 'mk')
  assert.equal(langOf('Ich heiße Ana.'), 'de')
  assert.equal(isMk('A1'), false)
})

test('Latin letters for every Macedonian letter', () => {
  assert.equal(toLatin('Јас учам македонски.'), 'Jas učam makedonski.')
  assert.equal(toLatin('Ѓорѓи, ќерка, љубов, коњ, џеб, ѕвезда, жена, шеќер, цвет, храна'), 'Gjorgji, kjerka, ljubov, konj, džeb, dzvezda, žena, šekjer, cvet, hrana')
  assert.equal(/[\u0400-\u04FF]/.test(toLatin('АБВГДЃЕЖЗЅИЈКЛЉМНЊОПРСТЌУФХЦЧЏШабвгдѓежзѕијклљмнњопрстќуфхцчџшѐѝ')), false)
})

test('typed answers count in Cyrillic and in Latin letters', () => {
  assert.ok(same('Јас сум Ана', ['Јас сум Ана.']))
  assert.ok(same('jas sum ana', ['Јас сум Ана.']))
  for (const typed of ['šekjer', 'shekjer', 'шеќер']) assert.ok(same(typed, ['шеќер']), typed)
  assert.ok(same('žena', ['жена'])); assert.ok(same('zhena', ['жена']))
  assert.ok(same('yabolko', ['јаболко']))
  assert.equal(same('kuka', ['куќа']), false)
  assert.equal(same('schon', ['schön']), false, 'German keeps its own rules')
})

test('dictation marks Macedonian words', () => {
  assert.deepEqual(diffWords('jas sum marko', 'Јас сум Ана.').map(w => w.ok), [true, true, false])
})

test('the word for "the" grows on the end of the noun', () => {
  const the = (word, article) => withThe({ word, article })
  assert.equal(the('маж', 'еден'), 'мажот'); assert.equal(the('татко', 'еден'), 'таткото'); assert.equal(the('колега', 'еден'), 'колегата')
  assert.equal(the('книга', 'една'), 'книгата'); assert.equal(the('ноќ', 'една'), 'ноќта'); assert.equal(the('радост', 'една'), 'радоста')
  assert.equal(the('дете', 'едно'), 'детето'); assert.equal(the('такси', 'едно'), 'таксито')
})

test('Macedonian nouns are read with gender and plural', () => {
  assert.deepEqual(data.parseWord('книга (f), книги | book | Читам книга.', 'x'), { id: 'x:книга', lang: 'mk', de: 'книга', article: 'една', word: 'книга', plural: 'книги', pluralOnly: false, en: 'book', example: 'Читам книга.' })
  assert.equal(data.parseWord('родители (pl) | parents | x').pluralOnly, true)
  assert.equal(data.parseWord('работи | to work | x').article, undefined)
})

test('one course at a time, and the other keeps its place', () => {
  assert.equal(data.course, 'de'); assert.equal(data.levels[0].id, 'a1')
  assert.ok(data.allLevels.some(l => l.id === 'mk-a1'))
  assert.equal(data.courseOf('mk-a1-01'), 'mk'); assert.equal(data.courseOf('a1-01'), 'de')
  assert.equal(data.levelIdOf('mk-a1-01:книга'), 'mk-a1'); assert.equal(data.levelIdOf('a2-03:der Hund'), 'a2')
  data.useCourse('mk')
  assert.deepEqual(data.levels.map(l => l.id), ['mk-a1'])
  assert.equal(data.myLevel({ level: 'b1' }).id, 'mk-a1')
  data.useCourse('de')
  assert.equal(data.myLevel({ level: 'b1' }).id, 'b1')
})

test('word questions ask in the right language', mk(() => {
  const level = data.levels[0], qs = wordQuestions(level.lessons[2], level)
  assert.ok(qs.some(q => q.options.join() === 'еден,една,едно'))
  for (const q of qs) { assert.ok(!/German/.test(q.ask ?? '')); assert.ok(q.options.includes(q.answer)); assert.equal(new Set(q.options).size, q.options.length) }
  assert.match(reviewQuestion(data.wordsOf(level.lessons[2])[0], level, 4).ask, /Macedonian/)
  assert.equal(showAnswer({ type: 'tf' }, true), 'точно')
  assert.equal(lessonTest(level.lessons[0], level).ref, 'mk-a1-01')
}))

test('due words and the daily plan stay inside the course', () => {
  const s = emptyState(), german = data.wordsOf(data.levels[0].lessons[0])[0].id
  const mkLesson = data.allLevels.find(l => l.id === 'mk-a1').lessons[2], macedonian = data.wordsOf(mkLesson)[0].id
  for (const id of [german, macedonian]) s.cards[id] = { box: 0, due: 0, t: 1, ok: 0, no: 1 }
  s.steps['a1-01/words'] = { s: 80, t: 1 }
  assert.equal(data.wordById(macedonian).lang, 'mk')
  assert.deepEqual(todayPlan(s).words, [german])
  data.useCourse('mk')
  assert.equal(planReady(s), false)
  s.steps['mk-a1-03/practice'] = { s: 20, t: 1 }
  assert.deepEqual(todayPlan(s).words, [macedonian])
  assert.equal(currentLesson(s, data.levels).level.id, 'mk-a1')
  data.useCourse('de')
})

test('tapping and searching finds Macedonian words', mk(() => {
  const noun = data.levels.flatMap(l => l.lessons).flatMap(data.wordsOf).find(w => w.article === 'една' && w.plural)
  assert.equal(findWord(noun.word).word, noun.word)
  assert.equal(findWord(withThe(noun)).word, noun.word)
  assert.equal(findWord(noun.plural).word, noun.word)
  assert.ok(searchWords(toLatin(noun.word)).some(w => w.word === noun.word))
  assert.equal(findWord('Tisch'), null)
}))

test('short praise exists in both languages', () => {
  const german = ['morning', 'day', 'evening', 'right', 'wellDone', 'passed'].map(k => t(k))
  data.useCourse('mk')
  for (const [i, k] of ['morning', 'day', 'evening', 'right', 'wellDone', 'passed'].entries()) { assert.ok(isMk(t(k)), k); assert.notEqual(t(k), german[i]) }
  data.useCourse('de')
})

test('without a voice the dictation becomes writing in Cyrillic, and Latin letters no longer count there', async () => {
  const { dictation, isRight } = await import('../js/quiz.js')
  const heard = dictation('Ова е мојата мајка.', true), seen = dictation('Ова е мојата мајка.', false)
  assert.equal(heard.type, 'dict')
  assert.equal(seen.type, 'type')
  assert.equal(seen.prompt, 'Ova e mojata majka.')
  assert.ok(isRight(heard, 'ova e mojata majka'))
  assert.ok(isRight(seen, 'ова е мојата мајка'))
  assert.ok(!isRight(seen, 'Ova e mojata majka.'))
  assert.equal(dictation('Guten Tag, Frau Weber!', false).type, 'dict')
})

test('no Latin letter hides inside a Macedonian word, and no letter of a neighbouring language', () => {
  const all = JSON.stringify(data.allLevels.filter(l => l.course === 'mk')) + ['morning', 'notPassed'].map(k => { data.useCourse('mk'); const s = t(k); data.useCourse('de'); return s }).join(' ')
  const words = all.replace(/\\n/g, ' ').match(/[\p{L}]+/gu)
  assert.deepEqual(words.filter(w => /[\u0400-\u04FF]/.test(w) && /[A-Za-z\u00C0-\u024F]/.test(w)), [])
  assert.deepEqual(words.filter(w => /[йыъьэюящёєіїћђў]/i.test(w)), [])
})

test('the tutor is told to teach Macedonian, and nothing German is left in its rules', async () => {
  const { systemPrompt, MODES, ROLES } = await import('../supabase/functions/tutor/prompts.ts')
  const german = /German|Perfekt|\b(der|die|das)\b|¨/
  for (const mode of MODES) for (const scene of mode === 'role' ? Object.keys(ROLES) : ['']) {
    const p = systemPrompt(mode, 'a1', 'TOPIC', scene, 'mk')
    assert.ok(!german.test(p), `${mode} ${scene}: ${p.match(german)}`)
    assert.match(p, /TOPIC/)
  }
  assert.match(systemPrompt('words', 'a1', '', '', 'mk'), /книга \(f\), книги \| book/)
  assert.equal(systemPrompt('ask', 'a1', 'x'), systemPrompt('ask', 'a1', 'x', '', 'de'))
  assert.match(systemPrompt('words', 'a1', ''), /der Hund, -e/)
})
