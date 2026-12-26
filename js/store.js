// The one place that holds progress. Saved on the device at once, synced when signed in.
import { emptyState, clean, mergeState, loadLocal, saveLocal, dropLocal, dayKey } from './state.js'
import { review } from './srs.js'
import { syncOnce } from './sync-core.js'
import { SUPABASE_URL, SUPABASE_KEY } from './config.js'
import { taskState, progressOf, byHand } from './tasks.js'
import { useLists, useCourse } from '../data/index.js'
import { cleanStyle, styleOf } from './look.js'

const GUEST = 'guest'
const device = (() => {
  const fresh = Math.random().toString(36).slice(2, 10)
  try { const k = 'deutsch-lernen:device'; const d = localStorage.getItem(k) || fresh; localStorage.setItem(k, d); return d } catch { return fresh }
})()

// What an admin set for this learner. "loaded" is no, yes or error.
const noWork = () => ({ tasks: [], lists: [], lessons: [], duels: [], goal: null, loaded: 'no' })
export const store = { state: loadLocal(GUEST), user: null, sync: 'off', storageOk: true, work: noWork() }
const listeners = new Set()
export const onChange = fn => { listeners.add(fn); return () => listeners.delete(fn) }
const notify = () => listeners.forEach(f => f())
const who = () => store.user?.id ?? GUEST

let timer
function save() {
  store.storageOk = saveLocal(who(), store.state)
  notify()
  if (store.user) { clearTimeout(timer); timer = setTimeout(syncNow, 1500) }
}

export function setProfile(patch) { store.state.profile = { ...store.state.profile, ...patch, t: Date.now() }; save() }
// Changes what is being learned, here and on her other devices.
export function setCourse(id) { useCourse(id); setProfile({ course: id }) }
// How this person wants the app to look. What is on screen counts until somebody chooses something.
export const myStyle = () => styleOf(store.state.profile) ?? cleanStyle(globalThis.getLook?.())
export function setStyle(patch) {
  const style = cleanStyle({ ...myStyle(), ...patch })
  store.state.profile = { ...store.state.profile, theme: style.theme, look: style.mode, style: { ...style, t: Date.now() } }
  save()
}
export function addPoints(n = 1) {
  if (!n) return
  const day = (store.state.days[dayKey()] ??= {})
  day[device] = (day[device] ?? 0) + n
  save()
}
export function setStep(key, s) {
  const old = store.state.steps[key]
  if (!old || s > old.s) store.state.steps[key] = { s, t: Date.now() }
  save()
}
export const stepScore = key => store.state.steps[key]?.s
// A word she wants to keep, e.g. from a call: it joins her words and comes up at the next review.
export function keepWord(id) {
  if (store.state.cards[id]) return false
  const now = Date.now()
  store.state.cards[id] = { box: 0, due: now, t: now, ok: 0, no: 0 }
  save()
  return true
}
export function reviewWord(id, ok) { store.state.cards[id] = review(store.state.cards[id], ok); save() }
export function setNote(key, text) { store.state.notes[key] = { text: text.slice(0, 6000), t: Date.now() }; save() }
// Small things worth remembering: a finished daily plan, sentences said aloud.
export function mark(key, n = 1) { store.state.marks[key] = { n: (store.state.marks[key]?.n ?? 0) + n, t: Date.now() }; save() }
export function setMark(key, n) { store.state.marks[key] = { n, t: Date.now() }; save() }
export function addTest(record) {
  const id = `${record.t}-${device}`
  store.state.tests[id] = record
  save()
  return id
}

// ---- account ----
export const client = globalThis.supabase?.createClient(SUPABASE_URL, SUPABASE_KEY)

const db = () => ({
  async pull() {
    const { data, error } = await client.from('progress').select('state,rev').maybeSingle()
    if (error) throw error
    return data
  },
  async insert(state) {
    const { error } = await client.from('progress').insert({ state })
    if (error && error.code !== '23505') throw error
    return !error
  },
  async update(state, rev) {
    const { data, error } = await client.from('progress').update({ state, rev: rev + 1, updated_at: new Date().toISOString() }).eq('rev', rev).select('rev')
    if (error) throw error
    return data.length === 1
  },
})

let running = null
export function syncNow() {
  if (!store.user || !client) return Promise.resolve(false)
  return (running ??= (async () => {
    const user = store.user.id
    store.sync = 'busy'; notify()
    try {
      const merged = await syncOnce(db(), store.state)
      if (store.user?.id !== user) return false
      store.state = mergeState(store.state, merged) // answers given while syncing stay
      saveLocal(user, store.state)
      store.sync = 'ok'
      reportDone().catch(e => console.warn('tasks', e?.message))
      return true
    } catch (e) {
      console.warn('sync', e?.message)
      store.sync = 'error'
      return false
    } finally { running = null; notify() }
  })())
}

// ---- tasks: the server has the original, the device keeps a copy for being offline ----
const workKey = id => `deutsch-lernen:work:${id}`
function setWork(work) { store.work = work; useLists([...work.lists, ...work.lessons]) }
function keepWork(user) { try { localStorage.setItem(workKey(user), JSON.stringify(store.work)) } catch { /* full or blocked: it is loaded again next time */ } }
function savedWork(user) {
  try {
    const w = JSON.parse(localStorage.getItem(workKey(user)))
    return Array.isArray(w?.tasks) && Array.isArray(w.lists) ? { ...noWork(), ...w } : noWork()
  } catch { return noWork() }
}
const fetched = ({ data, error }) => { if (error) throw error; return data }

export async function loadWork() {
  const user = store.user?.id
  if (!user || !client) return
  try {
    const [tasks, lists, goal, lessons, duels] = (await Promise.all([
      client.from('tasks').select('*').eq('user_id', user).order('created_at', { ascending: false }).limit(200),
      client.from('word_lists').select('id,title,words'),
      client.from('goals').select('week_points').eq('user_id', user).maybeSingle(),
      client.from('own_lessons').select('id,user_id,title,en,body,audio,words,questions').eq('published', true).order('created_at', { ascending: false }),
      client.rpc('my_duels'),
    ])).map(fetched)
    if (store.user?.id !== user) return
    // Admins may read every lesson, but on their own start page they see only what is meant for them.
    setWork({ tasks, lists, lessons: lessons.filter(l => !l.user_id || l.user_id === user), duels, goal: goal?.week_points ?? null, loaded: 'yes' })
    keepWork(user)
    await reportDone()
  } catch (e) {
    console.warn('tasks', e?.message)
    if (store.user?.id === user && store.work.loaded === 'no') store.work = { ...store.work, loaded: 'error' }
  }
  notify()
}
// Lessons, tests and words tick themselves off; the server is told once.
async function reportDone() {
  const user = store.user?.id
  for (const task of store.work.tasks) {
    if (byHand(task) || task.done_at || taskState(task, store.state, store.work.lists) !== 'done') continue
    const { score } = progressOf(task, store.state, store.work.lists)
    fetched(await client.rpc('finish_task', { p_id: task.id, p_score: score }))
    if (store.user?.id !== user) return
    task.done_at = new Date().toISOString(); task.score = score
    keepWork(user)
  }
}
export async function handIn(id, text) {
  if (fetched(await client.rpc('hand_in_task', { p_id: id, p_answer: text })) !== true) throw new Error('refused')
  await loadWork()
}

export async function handInVoice(id, path) {
  if (fetched(await client.rpc('hand_in_voice', { p_id: id, p_path: path })) !== true) throw new Error('refused')
  await loadWork()
}

function enter(user) {
  if (store.user?.id === user.id) return
  store.user = { id: user.id, email: user.email }
  store.state = mergeState(loadLocal(user.id), loadLocal(GUEST))
  if (saveLocal(user.id, store.state)) dropLocal(GUEST)
  setWork(savedWork(user.id))
  notify()
  syncNow()
  loadWork()
}
export async function startAccount() {
  if (!client) return
  const { data } = await client.auth.getSession()
  if (data?.session?.user) enter(data.session.user)
  client.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT' && store.user) leave() })
  addEventListener('online', () => { syncNow(); loadWork() })
  document.addEventListener('visibilitychange', () => { syncNow(); if (!document.hidden) loadWork() })
}
export async function signIn(email, password) {
  if (!client) return 'offline'
  const { data, error } = await client.auth.signInWithPassword({ email, password })
  if (error) return error.code === 'invalid_credentials' ? 'wrong' : 'offline'
  enter(data.user)
  return null
}
function leave() { store.user = null; store.sync = 'off'; store.state = loadLocal(GUEST); setWork(noWork()); notify() }
// Progress stays on the device only if it could not be saved online.
export async function signOut() {
  clearTimeout(timer)
  if (running) await running
  const user = store.user.id
  const saved = await syncNow()
  await client.auth.signOut({ scope: 'local' })
  if (saved) dropLocal(user)
  dropLocal(`work:${user}`)
  dropLocal(`chat:${user}`); dropLocal(`chat:${user}:mk`)
  if (store.user) leave()
  return saved
}
export async function changePassword(password) {
  const { error } = await client.auth.updateUser({ password })
  return error ? error.message : null
}
export { emptyState, clean }
