// The learner's progress. Every part can be merged, so two devices never overwrite each other.
const KEEP_TESTS = 80
const PARTS = ['steps', 'cards', 'days', 'tests', 'notes', 'marks']

export const emptyState = () => ({ v: 1, profile: { goal: 20, level: 'a1', t: 0 }, steps: {}, cards: {}, days: {}, tests: {}, notes: {}, marks: {} })

const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x)

export function clean(raw) {
  const s = emptyState()
  if (!isObj(raw)) return s
  if (isObj(raw.profile)) s.profile = { ...s.profile, ...raw.profile }
  if (!isObj(s.profile.style)) delete s.profile.style
  for (const p of PARTS) if (isObj(raw[p])) s[p] = Object.fromEntries(Object.entries(raw[p]).filter(([, v]) => isObj(v)))
  return s
}

const latest = (x, y) => (!x ? y : !y ? x : (y.t ?? 0) > (x.t ?? 0) ? y : x)

// The look has its own time: choosing a design on a new phone must not bring back an empty name or an old goal.
function joinProfile(a, b) {
  const { style: _, ...rest } = latest(a, b), style = latest(a.style, b.style)
  return style ? { ...rest, style } : rest
}

// Keys are sorted so that merging in either order gives the same document.
function join(a, b, pick) {
  const out = {}
  for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) out[k] = pick(a[k], b[k])
  return out
}

export function mergeState(a, b) {
  a = clean(a); b = clean(b)
  const best = (x, y) => (!x ? y : !y ? x : x.s === y.s ? latest(x, y) : x.s > y.s ? x : y)
  const tests = join(a.tests, b.tests, latest)
  const newest = Object.keys(tests).sort((x, y) => tests[y].t - tests[x].t).slice(0, KEEP_TESTS).sort()
  return {
    v: 1,
    profile: joinProfile(a.profile, b.profile),
    steps: join(a.steps, b.steps, best),
    cards: join(a.cards, b.cards, latest),
    days: join(a.days, b.days, (x = {}, y = {}) => join(x, y, (p = 0, q = 0) => Math.max(p, q))),
    tests: Object.fromEntries(newest.map(k => [k, tests[k]])),
    notes: join(a.notes, b.notes, latest),
    marks: join(a.marks, b.marks, latest),
  }
}

export function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const pointsOn = (s, key) => Object.values(s.days[key] || {}).reduce((n, x) => n + x, 0)

export function streak(s, today = new Date()) {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12)
  if (!pointsOn(s, dayKey(d))) d.setDate(d.getDate() - 1)
  let n = 0
  while (pointsOn(s, dayKey(d))) { n++; d.setDate(d.getDate() - 1) }
  return n
}

const KEY = who => `deutsch-lernen:${who}`

export function loadLocal(who, storage = globalThis.localStorage) {
  try { return clean(JSON.parse(storage.getItem(KEY(who)))) } catch { return emptyState() }
}

export function saveLocal(who, state, storage = globalThis.localStorage) {
  try { storage.setItem(KEY(who), JSON.stringify(state)); return true } catch { return false }
}

export function dropLocal(who, storage = globalThis.localStorage) {
  try { storage.removeItem(KEY(who)) } catch { /* nothing stored, nothing to remove */ }
}

// JSON with sorted keys, because the database does not keep their order.
export function stable(x) {
  if (Array.isArray(x)) return `[${x.map(stable).join(',')}]`
  if (isObj(x)) return `{${Object.keys(x).sort().map(k => `${JSON.stringify(k)}:${stable(x[k])}`).join(',')}}`
  return JSON.stringify(x) ?? 'null'
}
