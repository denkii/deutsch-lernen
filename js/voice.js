// Recordings kept on the server: "voices" by an admin for everybody, "recordings" by a learner for a task.
import { client, store } from './store.js'
import { playUrl } from './speech.js'

const HOUR = 3600, known = new Map()
const EXT = { 'audio/mp4': 'm4a', 'audio/webm': 'webm', 'audio/ogg': 'ogg' }
const cleanType = type => (EXT[type] ? type : 'audio/webm')

// The files are private, so each gets an address that works for an hour. Fetched ahead, because a phone only plays right after a tap.
export async function voiceUrls(paths, bucket = 'voices') {
  const need = [...new Set(paths)].filter(p => p && !(known.get(p)?.until > Date.now()))
  if (need.length && client && store.user) {
    const { data, error } = await client.storage.from(bucket).createSignedUrls(need, HOUR)
    if (error) throw error
    for (const d of data) if (d.signedUrl) known.set(d.path, { url: d.signedUrl, until: Date.now() + (HOUR - 300) * 1000 })
  }
  return paths.map(p => known.get(p)?.url)
}
export const prepare = words => { voiceUrls(words.map(w => w.audio).filter(Boolean)).catch(e => console.warn('voices', e?.message)) }
// Plays the recording of a word if there is one, otherwise says it with the voice of the device.
export function playWord(w, otherwise) {
  const url = w.audio && known.get(w.audio)?.url
  if (url) playUrl(url).catch(otherwise); else otherwise()
}
export async function upload(bucket, folder, name, { blob, type }) {
  const contentType = cleanType(type), path = `${folder}/${name}-${Date.now()}.${EXT[contentType]}`
  const { error } = await client.storage.from(bucket).upload(path, blob, { contentType })
  if (error) throw error
  return path
}
export async function removeFiles(bucket, paths) {
  const list = paths.filter(Boolean)
  if (!list.length) return
  const { error } = await client.storage.from(bucket).remove(list)
  if (error) console.warn('files', error.message)
}
// Everything a learner handed in for these tasks, also earlier tries.
export async function removeRecordings(tasks) {
  const files = await Promise.all(tasks.filter(t => t.kind === 'voice').map(async t => ((await client.storage.from('recordings').list(t.user_id, { search: t.id })).data ?? []).map(f => `${t.user_id}/${f.name}`)))
  await removeFiles('recordings', files.flat())
}
