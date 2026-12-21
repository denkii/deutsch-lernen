// The der/die/das game: one point a right answer, one more when it came within 1.5 seconds, two more every five in a row.
export function scoreGame(answers) {
  let points = 0, run = 0, best = 0
  for (const { ok, ms } of answers) {
    if (!ok) { run = 0; continue }
    run++; best = Math.max(best, run)
    points += 1 + (ms < 1500 ? 1 : 0) + (run % 5 === 0 ? 2 : 0)
  }
  return { points, best }
}
export const gameNouns = words => words.filter(w => w.article && !w.pluralOnly)
