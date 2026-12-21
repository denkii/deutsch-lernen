// The one place that holds progress. Saved on the device at once, synced when signed in.
import { emptyState, clean, mergeState, loadLocal, saveLocal, dropLocal, dayKey } from './state.js'
import { review } from './srs.js'
import { syncOnce } from './sync-core.js'
import { SUPABASE_URL, SUPABASE_KEY } from './config.js'

const GUEST = 'guest'
const device = (() => {
  const fresh = Math.random().toString(36).slice(2, 10)
  try { const k = 'deutsch-lernen:device'; const d = localStorage.getItem(k) || fresh; localStorage.setItem(k, d); return d } catch { return fresh }
})()

export const store = { state: loadLocal(GUEST), user: null, sync: 'off', storageOk: true }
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
export function reviewWord(id, ok) { store.state.cards[id] = review(store.state.cards[id], ok); save() }
export function setNote(key, text) { store.state.notes[key] = { text: text.slice(0, 6000), t: Date.now() }; save() }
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
      return true
    } catch (e) {
      console.warn('sync', e?.message)
      store.sync = 'error'
      return false
    } finally { running = null; notify() }
  })())
}

function enter(user) {
  if (store.user?.id === user.id) return
  store.user = { id: user.id, email: user.email }
  store.state = mergeState(loadLocal(user.id), loadLocal(GUEST))
  if (saveLocal(user.id, store.state)) dropLocal(GUEST)
  notify()
  syncNow()
}
export async function startAccount() {
  if (!client) return
  const { data } = await client.auth.getSession()
  if (data?.session?.user) enter(data.session.user)
  client.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT' && store.user) leave() })
  addEventListener('online', syncNow)
  document.addEventListener('visibilitychange', syncNow)
}
export async function signIn(email, password) {
  if (!client) return 'offline'
  const { data, error } = await client.auth.signInWithPassword({ email, password })
  if (error) return error.code === 'invalid_credentials' ? 'wrong' : 'offline'
  enter(data.user)
  return null
}
function leave() { store.user = null; store.sync = 'off'; store.state = loadLocal(GUEST); notify() }
// Progress stays on the device only if it could not be saved online.
export async function signOut() {
  clearTimeout(timer)
  if (running) await running
  const user = store.user.id
  const saved = await syncNow()
  await client.auth.signOut({ scope: 'local' })
  if (saved) dropLocal(user)
  if (store.user) leave()
  return saved
}
export async function changePassword(password) {
  const { error } = await client.auth.updateUser({ password })
  return error ? error.message : null
}
// ---- admin: the database decides who gets an answer ----
export async function isAdmin() {
  if (!client || !store.user) return false
  const { data, error } = await client.rpc('is_admin')
  return !error && data === true
}
export async function learners() {
  if (!client) throw new Error('offline')
  const { data, error } = await client.rpc('learner_overview')
  if (error) throw error
  return data
}
export { emptyState, clean }
