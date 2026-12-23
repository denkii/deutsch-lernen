// Free text messages: the site keeps them in a queue, and the admin's iPhone sends them with a shortcut.
export const TEXT_MAX = 300
// International numbers only (+41 …, 0041 …), because the iPhone needs the country to reach the right person.
export function phoneNumber(input) {
  const s = String(input ?? '').trim().replace(/^00/, '+')
  if (!/^\+[\d\s()./-]+$/.test(s)) return null
  const n = '+' + s.slice(1).replace(/\D/g, '')
  return /^\+[1-9]\d{6,14}$/.test(n) ? n : null
}
export const textOk = text => { const t = String(text ?? '').trim(); return t.length > 0 && t.length <= TEXT_MAX }
// The key in the iPhone link; only its hash is stored
export function relayKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_')
}
export async function hashKey(key) {
  const sum = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))
  return [...new Uint8Array(sum)].map(b => b.toString(16).padStart(2, '0')).join('')
}
export const relayLink = (url, key) => `${url}/functions/v1/texts?key=${encodeURIComponent(key)}`
