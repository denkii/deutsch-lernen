// Web push as the standards describe it (RFC 8291 for the message, RFC 8292 for who sends it), with the crypto built into the runtime.
const enc = new TextEncoder()
type Bytes = Uint8Array<ArrayBuffer>
export const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
export const unb64 = (s: string): Bytes => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const join = (...parts: Uint8Array[]): Bytes => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length } return out }
const EC = { name: 'ECDH', namedCurve: 'P-256' }, SIGN = { name: 'ECDSA', namedCurve: 'P-256' }

export type Vapid = { public: string; private: JsonWebKey }
export type Device = { endpoint: string; p256dh: string; auth: string }

export async function newVapid(): Promise<Vapid> {
  const pair = await crypto.subtle.generateKey(SIGN, true, ['sign', 'verify']) as CryptoKeyPair
  return { public: b64(await crypto.subtle.exportKey('raw', pair.publicKey)), private: await crypto.subtle.exportKey('jwk', pair.privateKey) }
}
async function derive(salt: Bytes, secret: Bytes, info: Bytes, length: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8))
}
export async function encrypt(text: string, d: Device, pair?: CryptoKeyPair, salt: Bytes = crypto.getRandomValues(new Uint8Array(16))): Promise<Bytes> {
  const theirs = unb64(d.p256dh), own = pair ?? await crypto.subtle.generateKey(EC, true, ['deriveBits']) as CryptoKeyPair
  const mine = new Uint8Array(await crypto.subtle.exportKey('raw', own.publicKey))
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, EC, false, []) }, own.privateKey, 256))
  const ikm = await derive(unb64(d.auth), shared, join(enc.encode('WebPush: info\0'), theirs, mine), 32)
  const key = await derive(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), nonce = await derive(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12)
  const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']), join(enc.encode(text), Uint8Array.of(2)))
  return join(salt, Uint8Array.of(0, 0, 16, 0, mine.length), mine, new Uint8Array(body))
}
export async function token(endpoint: string, vapid: Vapid, subject: string): Promise<string> {
  const part = (o: unknown) => b64(enc.encode(JSON.stringify(o)))
  const head = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })}`
  const key = await crypto.subtle.importKey('jwk', vapid.private, SIGN, false, ['sign'])
  return `${head}.${b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(head)))}`
}
// "sent", "gone" when the device no longer wants messages, or "failed"
export async function push(d: Device, message: Record<string, string>, vapid: Vapid, subject: string): Promise<'sent' | 'gone' | 'failed'> {
  try {
    const res = await fetch(d.endpoint, { method: 'POST', redirect: 'manual', body: await encrypt(JSON.stringify(message), d), headers: {
      Authorization: `vapid t=${await token(d.endpoint, vapid, subject)}, k=${vapid.public}`, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '10800', Urgency: 'normal', Topic: 'daily' } })
    if (res.ok) return 'sent'
    if (res.status === 404 || res.status === 410) return 'gone'
    console.error('push', new URL(d.endpoint).host, res.status, (await res.text()).slice(0, 200))
  } catch (e) { console.error('push', String(e)) }
  return 'failed'
}
