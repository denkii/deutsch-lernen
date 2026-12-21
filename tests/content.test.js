import test from 'node:test'
import assert from 'node:assert/strict'
import { levels, placement, parseWord, wordsOf } from '../data/index.js'

const TYPES = { mc: 4, gap: 4, order: 4, type: 4, tf: 4 }

function checkQuestion(q, where) {
  const [type, prompt, answer, last] = q
  assert.ok(TYPES[type], `${where}: unknown type ${type}`)
  assert.ok(prompt?.trim(), `${where}: empty prompt`)
  if (type === 'mc') {
    assert.ok(answer.length >= 3, `${where}: too few options in "${prompt}"`)
    assert.equal(new Set(answer).size, answer.length, `${where}: duplicate option in "${prompt}"`)
  } else if (type === 'tf') assert.equal(typeof answer, 'boolean', `${where}: "${prompt}" needs true or false`)
  else if (type === 'order') assert.ok(typeof answer === 'string' && answer.split(' ').length >= 3, `${where}: "${prompt}"`)
  else assert.ok(Array.isArray(answer) && answer.length && answer.every(a => a.trim()), `${where}: "${prompt}" has no answer`)
  if (type === 'gap') assert.ok(prompt.includes('___'), `${where}: no gap in "${prompt}"`)
  assert.ok(last?.trim(), `${where}: no explanation for "${prompt}"`)
}

function checkText(part, where) {
  for (const q of part.q) checkQuestion(q, where)
}

test('six levels, A1 with 12 lessons and the others with 6', () => {
  assert.deepEqual(levels.map(l => l.name), ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])
  assert.deepEqual(levels.map(l => l.lessons.length), [12, 6, 6, 6, 6, 6])
})

for (const level of levels) {
  test(`${level.name}: every lesson is complete`, () => {
    level.lessons.forEach((l, i) => {
      assert.equal(l.id, `${level.id}-${String(i + 1).padStart(2, '0')}`)
      for (const k of ['title', 'en', 'dict']) assert.ok(l[k]?.trim(), `${l.id}: ${k}`)
      const words = wordsOf(l)
      assert.ok(words.length >= 10, `${l.id}: words`)
      assert.equal(new Set(words.map(w => w.id)).size, words.length, `${l.id}: duplicate word`)
      assert.ok(words.filter(w => w.article).length >= 4, `${l.id}: needs four nouns`)
      for (const w of words) {
        assert.ok(w.en && w.example, `${l.id}: ${w.de} needs English and an example`)
        if (/^(der|die|das) /.test(w.de)) assert.ok(w.article, `${l.id}: ${w.de} not read as a noun`)
      }
      assert.ok(l.grammar.p.length && l.grammar.eg.length, `${l.id}: grammar`)
      const width = l.grammar.tab[0].length
      assert.ok(l.grammar.tab.every(r => r.length === width), `${l.id}: uneven grammar table`)
      assert.ok(l.ex.length >= 7, `${l.id}: exercises`)
      l.ex.forEach(q => checkQuestion(q, `${l.id} practice`))
      checkText(l.read, `${l.id} reading`)
      checkText(l.listen, `${l.id} listening`)
      assert.ok(l.listen.x.every(s => /^[A-C]: ./.test(s)), `${l.id}: speaker missing`)
      assert.ok(l.write.pts.length >= 3 && l.write.m, `${l.id}: writing`)
      assert.ok(l.speak.p.length >= 3 && l.speak.m, `${l.id}: speaking`)
    })
    const e = level.exam
    assert.equal(e.read.q.length, 5); assert.equal(e.listen.q.length, 5)
    checkText(e.read, `${level.id} exam reading`); checkText(e.listen, `${level.id} exam listening`)
    assert.ok(e.listen.x.every(s => /^[A-C]: ./.test(s)))
    assert.ok(e.write.m && e.speak.m)
  })
}

test('no word appears with two different articles', () => {
  const seen = {}
  for (const l of levels) for (const le of l.lessons) for (const w of wordsOf(le)) if (w.article) {
    assert.ok(!seen[w.word] || seen[w.word] === w.article, `${w.word}: ${seen[w.word]} and ${w.article}`)
    seen[w.word] = w.article
  }
})

test('placement has three questions per level in rising order', () => {
  assert.deepEqual(placement.map(p => p[0]), levels.flatMap(l => [l.id, l.id, l.id]))
})

test('parseWord splits nouns, plural-only nouns and other words', () => {
  assert.deepEqual(parseWord('der Tisch, -e | table | Der Tisch ist groß.', 'x'), { id: 'x:der Tisch', de: 'der Tisch', article: 'der', word: 'Tisch', plural: '-e', pluralOnly: false, en: 'table', example: 'Der Tisch ist groß.' })
  assert.equal(parseWord('die Eltern (Pl.) | parents | x').pluralOnly, true)
  assert.equal(parseWord('gehen | to go | x').article, undefined)
})
