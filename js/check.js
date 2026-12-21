// Comparing what the learner typed with the expected answer.
const FOLD = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' }

export function normalize(text) {
  return String(text ?? '').normalize('NFC').toLowerCase()
    .replace(/[äöüß]/g, c => FOLD[c])
    .replace(/[„“”«»"]/g, '').replace(/[’‘´`']/g, '')
    .replace(/[.,!?;:…()]/g, ' ').replace(/\s[–—-]\s/g, ' ')
    .replace(/\s+/g, ' ').trim()
}

export function same(given, accepted) {
  const g = normalize(given)
  return g !== '' && accepted.some(a => normalize(a) === g)
}

// Marks each word of the target as heard or missed (longest common subsequence).
// "exact" also counts capital letters and punctuation.
export function diffWords(given, target, exact = false) {
  const words = target.split(/\s+/).filter(Boolean)
  const g = exact ? given.split(/\s+/).filter(Boolean) : normalize(given).split(' ').filter(Boolean)
  const w = exact ? words : words.map(normalize)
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
