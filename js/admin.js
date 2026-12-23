// What only an admin can do. The database checks every one of these calls itself.
import { client, store } from './store.js'

const got = ({ data, error }) => { if (error) throw error; return data }
const db = () => { if (!client) throw new Error('offline'); return client }

export async function isAdmin() {
  if (!client || !store.user) return false
  const { data, error } = await client.rpc('is_admin')
  return !error && data === true
}
export const learners = async () => got(await db().rpc('learner_overview'))
// Word levels, points per part of each test, and how often the tutor was asked this week.
export const learnerDetail = async id => got(await db().rpc('learner_detail', { p_id: id }))

export const getNote = async id => got(await db().from('learner_notes').select('text').eq('user_id', id).maybeSingle())?.text ?? ''
export const saveNote = async (id, text) => got(text ? await db().from('learner_notes').upsert({ user_id: id, text }) : await db().from('learner_notes').delete().eq('user_id', id))

export const allTasks = async () => got(await db().from('tasks').select('*').order('created_at', { ascending: false }).limit(1000))
export const oneTask = async id => got(await db().from('tasks').select('*').eq('id', id).maybeSingle())
export const addTasks = async rows => got(await db().from('tasks').insert(rows).select('id')).map(r => r.id)
export const changeTask = async (id, { title, note, due }) => got(await db().from('tasks').update({ title, note, due }).eq('id', id))
export const deleteTasks = async ids => got(await db().from('tasks').delete().in('id', ids))
export const reviewTask = async (id, { corrected, comment, rating }) => {
  if (got(await db().rpc('review_task', { p_id: id, p_corrected: corrected, p_comment: comment, p_rating: rating })) !== true) throw new Error('refused')
}
export const setGoal = async (id, points) => got(points
  ? await db().from('goals').upsert({ user_id: id, week_points: points })
  : await db().from('goals').delete().eq('user_id', id))

export const allLists = async () => got(await db().from('word_lists').select('*').order('created_at', { ascending: false }))
export const saveList = async (id, list) => got(id ? await db().from('word_lists').update(list).eq('id', id) : await db().from('word_lists').insert(list))
export const deleteList = async id => got(await db().from('word_lists').delete().eq('id', id))

// Lessons an admin wrote, duels, and which emails this admin wants
export const allOwn = async () => got(await db().from('own_lessons').select('*').order('created_at', { ascending: false }))
export const saveOwn = async (id, lesson) => got(id ? await db().from('own_lessons').update(lesson).eq('id', id) : await db().from('own_lessons').insert(lesson))
export const deleteOwn = async id => got(await db().from('own_lessons').delete().eq('id', id))
export const getRival = async id => got(await db().from('duels').select('rival_id').eq('user_id', id).maybeSingle())?.rival_id ?? null
export const setRival = async (id, rival) => got(rival ? await db().from('duels').upsert({ user_id: id, rival_id: rival }) : await db().from('duels').delete().eq('user_id', id))
export const mailChoice = async () => got(await db().from('admin_mail').select('news,weekly').eq('user_id', store.user.id).maybeSingle()) ?? { news: true, weekly: true }
export const setMailChoice = async choice => got(await db().from('admin_mail').upsert({ user_id: store.user.id, ...choice }))

// "sent", or the reason why not: not_configured, mail_failed, offline
export async function mailTasks(ids, remind = false) {
  // learners with a number also get a text; a missing setup or number is no reason to worry here
  textTasks(ids, remind).catch(() => {})
  const { data, error } = await db().functions.invoke('notify-task', { body: { ids, remind } })
  if (!error) return data.code
  const body = await error.context?.json?.().catch(() => null)
  return body?.code ?? 'offline'
}

// Free text messages (see texts.js): numbers, the iPhone link and the queue
export const getPhone = async id => got(await db().from('learner_phones').select('phone').eq('user_id', id).maybeSingle())?.phone ?? ''
export const setPhone = async (id, phone) => got(phone ? await db().from('learner_phones').upsert({ user_id: id, phone }) : await db().from('learner_phones').delete().eq('user_id', id))
export const textInfo = async () => got(await db().rpc('text_relay_info'))[0] ?? { ready: false, email: null, waiting: 0, last_sent: null }
export const setRelay = async (hash, email) => got(await db().rpc('set_text_relay', { p_hash: hash, p_email: email }))
// "queued", or why not: no_phone, not_set_up, not_configured, mail_failed, offline
async function texts(body) {
  const { data, error } = await db().functions.invoke('texts', { body })
  if (!error) return data.code
  const answer = await error.context?.json?.().catch(() => null)
  return answer?.code ?? 'offline'
}
export const sendText = (target, text) => texts({ ...target, text })
export const textTasks = (ids, remind = false) => texts({ ids, remind })
