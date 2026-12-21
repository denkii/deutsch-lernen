// Turns one row of the admin overview into the numbers the page shows.
import { clean, pointsOn, streak, dayKey } from './state.js'
import { levelById } from '../data/index.js'

export function learner(row, today = new Date()) {
  const st = clean({ steps: row.steps, days: row.days, tests: row.tests })
  const tests = Object.values(st.tests).sort((a, b) => (b.t ?? 0) - (a.t ?? 0))
  return {
    name: row.name ? String(row.name) : row.email,
    email: row.email,
    level: levelById(row.level)?.name ?? 'A1',
    saved: Date.parse(row.saved_at) || null,
    points: Object.keys(st.days).reduce((n, d) => n + pointsOn(st, d), 0),
    today: pointsOn(st, dayKey(today)),
    streak: streak(st, today),
    words: row.words ?? 0,
    passed: tests.filter(t => t.passed).length,
    steps: st.steps,
    tests,
  }
}
