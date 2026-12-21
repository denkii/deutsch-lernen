// A daily reminder on this device. On an iPhone this only works for a site on the Home Screen.
import { client, store } from './store.js'

const nav = globalThis.navigator ?? {}
export const isApple = () => /iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1)
export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || nav.standalone === true
export const canRemind = () => 'serviceWorker' in nav && 'PushManager' in globalThis && 'Notification' in globalThis

const registered = async () => (await nav.serviceWorker.getRegistration()) ?? null
const subscription = async () => (await registered())?.pushManager.getSubscription() ?? null
const got = ({ data, error }) => { if (error) throw error; return data }
export const pushKey = async () => got(await client.rpc('push_key'))

// "19:00", or null when this device is not reminded
export async function reminderAt() {
  if (!canRemind()) return null
  const sub = await subscription()
  if (!sub) return null
  return got(await client.from('push_subscriptions').select('remind_at').eq('endpoint', sub.endpoint).maybeSingle())?.remind_at?.slice(0, 5) ?? null
}
// "on", "denied" or "failed". The question for permission has to come first, straight after the tap.
export async function remindMe(at, key) {
  if (await Notification.requestPermission() !== 'granted') return 'denied'
  const reg = await registered()
  if (!reg || !key) return 'failed'
  await nav.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  const { endpoint, keys } = sub.toJSON()
  return got(await client.rpc('remind_me', { p_endpoint: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth, p_at: at, p_zone: Intl.DateTimeFormat().resolvedOptions().timeZone })) ? 'on' : 'failed'
}
export async function stopReminder() {
  if (!canRemind() || !client || !store.user) return
  const sub = await subscription()
  if (!sub) return
  await client.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}
