// What the tutor should know about the lesson she is on, so its answers fit what she is learning.
import { STEPS, myLevel } from '../data/index.js'
import { levelLabel } from './lang.js'
import { stepsDone } from './tasks.js'

export function lessonTopic(lesson, level, stepName = '') {
  const step = stepName ? `, step: ${stepName}` : ''
  return `Lesson ${levelLabel(level)} "${lesson.title}" (${lesson.en})${step}.\nGrammar of this lesson: ${lesson.grammar.t}. ${lesson.grammar.p.join(' ')}\nWords: ${lesson.words.map(w => w.split(' | ')[0]).join('; ')}`.slice(0, 1500)
}

// The first lesson she has not finished: in her own level, else in the first level that still has one.
export function currentLesson(state, levels) {
  const open = level => level.lessons.find(l => stepsDone(state.steps, l.id) < STEPS.length)
  const mine = myLevel(state.profile, levels)
  for (const level of [mine, ...levels].filter(Boolean)) {
    const lesson = open(level)
    if (lesson) return { lesson, level }
  }
  return null
}
