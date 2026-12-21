// Points of a practice exam. As in the real exam: 15 raw points a part, together turned into 100.
import { isRight, showAnswer, PASS } from './quiz.js'

const asQuestion = ([type, prompt, answer, why]) => ({ type, prompt, answer: type === 'mc' ? answer[0] : answer, why })
export function flatten(exam, part) {
  return part === 'listening'
    ? exam.listening.flatMap((p, i) => p.items.map((it, j) => [`l${i}.${j}`, asQuestion(it.q)]))
    : exam.reading.flatMap((p, i) => p.items.flatMap((it, j) => it.q.map((q, k) => [`r${i}.${j}.${k}`, asQuestion(q)])))
}

export function gradeExam(exam, n, { answers = {}, form = [], text = '', picks = {} }, now = Date.now()) {
  const wrong = []
  const count = (name, list) => list.reduce((sum, [key, q]) => {
    if (isRight(q, answers[key])) return sum + 1
    wrong.push({ section: name, q: q.prompt, given: showAnswer(q, answers[key]), right: showAnswer(q, q.answer), why: q.why })
    return sum
  }, 0)
  const listening = count('Listening', flatten(exam, 'listening')), reading = count('Reading', flatten(exam, 'reading'))
  const fields = exam.writing.form.fields.filter(([label, accepted], i) => {
    const ok = isRight({ type: 'type', accepted }, form[i])
    if (!ok) wrong.push({ section: 'Writing', q: label, given: form[i]?.trim() || '(no answer)', right: accepted[0], why: '' })
    return ok
  }).length
  const own = (key, k, max) => Math.min(max, Math.max(0, Number(picks[key + k]) || 0))
  const letter = text.trim() ? own('w', 0, 3) + own('w', 1, 3) + own('w', 2, 3) + own('w', 3, 1) : 0
  const speaking = exam.speaking.reduce((sum, p, i) => sum + own('s', i, p.max), 0)
  const sections = [['Listening', listening], ['Reading', reading], ['Writing', fields + letter], ['Speaking', speaking]].map(([name, raw]) => ({ name, points: raw, max: 15 }))
  const points = sections.reduce((sum, x) => sum + x.points, 0), score = Math.round((points / 60) * 100)
  const record = { t: now, kind: 'exam', ref: `a1-exam-${n}`, title: `Practice exam A1, set ${n}`, points, max: 60, score, passed: score >= PASS, sections, wrong }
  if (text.trim()) record.writing = { task: exam.writing.mail.de, text: text.trim().slice(0, 4000), model: exam.writing.mail.m }
  return record
}
