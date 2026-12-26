// Comparing what the learner typed with the expected answer.
import { foldMk, isMk } from './script.js'
const FOLD = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' }

export function normalize(text, mk = false) {
  const s = String(text ?? '').normalize('NFC').toLowerCase()
    .replace(/[äöüß]/g, c => FOLD[c])
    .replace(/[„“”«»"]/g, '').replace(/[’‘´`']/g, '')
    .replace(/[.,!?;:…()]/g, ' ').replace(/\s[–—-]\s/g, ' ')
    .replace(/\s+/g, ' ').trim()
  return mk ? foldMk(s) : s
}

export function same(given, accepted) {
  const mk = accepted.some(isMk), g = normalize(given, mk)
  return g !== '' && accepted.some(a => normalize(a, mk) === g)
}

// Marks each word of the target as heard or missed (longest common subsequence).
// "exact" also counts capital letters and punctuation.
export function diffWords(given, target, exact = false) {
  const words = target.split(/\s+/).filter(Boolean)
  const mk = isMk(target)
  const g = exact ? given.split(/\s+/).filter(Boolean) : normalize(given, mk).split(' ').filter(Boolean)
  const w = exact ? words : words.map(w => normalize(w, mk))
  const L = Array.from({ length: w.length + 1 }, () => Array(g.length + 1).fill(0))
  for (let i = w.length - 1; i >= 0; i--)
    for (let j = g.length - 1; j >= 0; j--)
      L[i][j] = w[i] === g[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])
  let j = 0
  return words.map((word, i) => {
    if (w[i] === '') return { word, ok: true }
    while (j < g.length && g[j] !== w[i] && L[i][j + 1] === L[i][j]) j++
    const ok = j < g.length && g[j] === w[i]
    if (ok) j++
    return { word, ok }
  })
}
