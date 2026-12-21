// Spaced repetition: each right answer moves a word one box up, a wrong one back to the start.
export const DAY = 86400000
const GAPS = [0, 1, 3, 7, 14, 30, 60]

export function review(card, ok, now = Date.now()) {
  const box = ok ? Math.min((card?.box ?? 0) + 1, GAPS.length - 1) : 0
  return { box, due: now + GAPS[box] * DAY, t: now, ok: (card?.ok ?? 0) + (ok ? 1 : 0), no: (card?.no ?? 0) + (ok ? 0 : 1) }
}

export function due(cards, now = Date.now()) {
  return Object.keys(cards).filter(id => cards[id].due <= now).sort((a, b) => cards[a].due - cards[b].due)
}
