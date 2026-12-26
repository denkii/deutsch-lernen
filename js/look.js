// Everything a person may change about the look of the app. Kept with the progress, so it follows to every device.
// Whatever comes back from storage or the server goes through cleanStyle(): unknown things fall back to the original.
import { getFeel, setFeel } from './feel.js'

const THEMES = ['ortsschild', 'ubahn', 'schwarzwald', 'bauhaus', 'nordsee', 'lebkuchen', 'biergarten', 'fachwerk', 'nachtzug', 'alpen']
export const ACCENTS = {
  yellow: ['Yellow', '#ffc914'], orange: ['Orange', '#f28c28'], red: ['Red', '#c8232c'], pink: ['Pink', '#d8437f'], violet: ['Violet', '#6b46c1'],
  blue: ['Blue', '#1c5fb8'], teal: ['Teal', '#0d7a84'], green: ['Green', '#1f7a4d'], slate: ['Slate', '#3d4a57'],
}
export const FONTS = { barlow: 'Road sign', jost: 'Geometric', zilla: 'Typewriter', fredoka: 'Round', atkinson: 'Like the text' }
export const SIZES = { s: 'Small', m: 'Normal', l: 'Large', xl: 'Very large' }
export const CARDS = { today: 'Today’s points', continue: 'Continue learning', quick: 'Practice shortcuts', plan: 'Ten minutes for today', levels: 'All levels' }
export const FIXED = ['continue', 'levels'] // they can move, but learning is never hidden
export const PLAIN = { theme: 'ortsschild', mode: 'auto', accent: '', font: '', size: 'm', home: Object.keys(CARDS), calm: false }

const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k)
export function cleanStyle(raw) {
  const s = raw && typeof raw === 'object' ? raw : {}, out = { ...PLAIN, home: [...PLAIN.home] }
  if (THEMES.includes(s.theme)) out.theme = s.theme
  if (['light', 'dark'].includes(s.mode)) out.mode = s.mode
  if (typeof s.accent === 'string' && /^#[0-9a-f]{6}$/i.test(s.accent)) out.accent = s.accent.toLowerCase()
  if (has(FONTS, s.font)) out.font = s.font
  if (has(SIZES, s.size)) out.size = s.size
  if (Array.isArray(s.home)) { const mine = [...new Set(s.home)].filter(c => has(CARDS, c)); out.home = [...mine, ...FIXED.filter(c => !mine.includes(c))] }
  for (const k of ['calm', 'haptics', 'sounds']) if (typeof s[k] === 'boolean') out[k] = s[k]
  return out
}
// null: nobody ever chose anything. Designs chosen before the page "Make it yours" existed lie next to the style.
export function styleOf(profile) {
  if (profile?.style && typeof profile.style === 'object') return cleanStyle(profile.style)
  return profile?.theme || profile?.look ? cleanStyle({ theme: profile.theme, mode: profile.look }) : null
}

// ---- colours that stay readable, whatever somebody picks ----
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
const hexOf = c => `#${c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`
const light = hex => { const [r, g, b] = rgb(hex).map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
export const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
// Moves a colour step by step towards black (0) or white (255) until it stands out enough on that side of the page.
function until(hex, page, least, to) {
  let out = hex
  const enough = c => (light(c) > light(page)) === (to === 255) && contrast(c, page) >= least
  for (let i = 1; i <= 25 && !enough(out); i++) out = hexOf(rgb(hex).map(v => v + (to - v) * (i / 25)))
  return out
}
// The hardest page of each kind: the darkest light one, the lightest dark one.
const LIGHT = '#dfe8ea', DARK = '#263644', INK = '#14202b'
const inkOn = hex => ['#ffffff', INK, '#000000'].find(c => contrast(c, hex) >= 4.5)
const strikeOn = hex => ['#d0202e', '#ffffff', INK].find(c => contrast(c, hex) >= 1.8)
export function accentVars(hex) {
  const set = (sign, edge, data) => ({ '--sign': sign, '--sign-ink': inkOn(sign), '--edge': edge, '--data': data, '--strike': strikeOn(sign) })
  const day = until(hex, '#ffffff', 1.4, 0), night = until(hex, DARK, 1.35, 255)
  return { light: set(day, until(day, LIGHT, 1.8, 0), until(day, LIGHT, 3.2, 0)), dark: set(night, night, until(night, DARK, 3.4, 255)) }
}

// Puts a style on. True when something changed.
let worn = ''
export function wear(style) {
  const s = cleanStyle(style), key = JSON.stringify(s)
  if (key === worn) return false
  worn = key
  const { theme, mode, accent, font, size, calm } = s
  globalThis.setLook?.({ theme, mode, accent, font, size, calm, vars: accent ? accentVars(accent) : null })
  const feel = getFeel(), mine = Object.fromEntries(['haptics', 'sounds'].filter(k => k in s && s[k] !== feel[k]).map(k => [k, s[k]]))
  if (Object.keys(mine).length) setFeel(mine)
  return true
}
