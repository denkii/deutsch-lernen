// Moments that deserve a little celebration, and numbers that count up.
// Everything visual stays still for people who asked their device for less motion.
import { cue, tap } from './feel.js'

export const calm = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true

const SLOTS = ['accent', 'der', 'die', 'das']

// Pure, so the shape of a burst can be tested: x is a share of the width, speeds are per frame.
export function confettiPieces(n, rnd = Math.random) {
  return Array.from({ length: n }, (_, i) => ({
    x: 0.15 + rnd() * 0.7,
    vx: (rnd() - 0.5) * 9,
    vy: -(9 + rnd() * 9),
    spin: (rnd() - 0.5) * 0.4,
    colour: SLOTS[i % SLOTS.length],
  }))
}

export function celebrate({ big = false, calm: still = calm() } = {}) {
  if (typeof document !== 'undefined') { cue('done'); tap() }
  if (still || typeof document === 'undefined') return false
  const css = getComputedStyle(document.body)
  const colour = { accent: css.getPropertyValue('--sign'), der: css.getPropertyValue('--der'), die: css.getPropertyValue('--die'), das: css.getPropertyValue('--das') }
  const ratio = Math.min(2, devicePixelRatio || 1), w = innerWidth, hgt = innerHeight
  const canvas = Object.assign(document.createElement('canvas'), { className: 'confetti', width: w * ratio, height: hgt * ratio })
  canvas.setAttribute('aria-hidden', 'true')
  document.body.append(canvas)
  const g = canvas.getContext('2d'); g.scale(ratio, ratio)
  const pieces = confettiPieces(big ? 140 : 70).map(p => ({ ...p, x: p.x * w, y: hgt * 0.72, a: 0, size: 6 + Math.random() * 6 }))
  const start = performance.now(), length = 1600
  const frame = t => {
    const left = 1 - (t - start) / length
    if (left <= 0) return canvas.remove()
    g.clearRect(0, 0, w, hgt); g.globalAlpha = Math.min(1, left * 2.5)
    for (const p of pieces) {
      p.vy += 0.42; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.a += p.spin
      g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = colour[p.colour] || '#888'; g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); g.restore()
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
  return true
}

// 0 → to in a short ease-out; straight to the number when motion is reduced.
export function countUp(el, to, ms = 700, show = String) {
  if (!el) return
  const end = Number(to) || 0
  if (calm() || end === 0) { el.textContent = show(end); return }
  const start = performance.now()
  const step = t => {
    const k = Math.min(1, (t - start) / ms), eased = 1 - (1 - k) ** 3
    el.textContent = show(Math.round(end * eased))
    if (k < 1) requestAnimationFrame(step)
  }
  el.textContent = show(0)
  requestAnimationFrame(step)
}

// A card that follows the finger and is thrown left, right or up. Buttons and keys call the same handlers.
export function swipe(el, { onLeft, onRight, onUp, threshold = 90 } = {}) {
  let start = null, dx = 0, dy = 0
  el.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('button')) return
    start = { x: e.clientX, y: e.clientY, id: e.pointerId }; dx = dy = 0
    el.setPointerCapture?.(e.pointerId); el.style.transition = 'none'
  })
  el.addEventListener('pointermove', e => {
    if (!start || e.pointerId !== start.id) return
    dx = e.clientX - start.x; dy = e.clientY - start.y
    if (!calm()) el.style.transform = `translate(${dx}px, ${Math.min(dy, 0)}px) rotate(${dx / 16}deg)`
  })
  const back = () => { el.style.transition = 'transform .5s var(--spring)'; el.style.transform = '' }
  el.addEventListener('pointerup', () => {
    if (!start) return
    start = null; el.dataset.dragged = Math.abs(dx) + Math.abs(dy) > 10 ? '1' : ''
    const side = Math.abs(dx) >= threshold && Math.abs(dx) > -dy ? (dx > 0 ? onRight : onLeft) : -dy >= threshold ? onUp : null
    if (side) side(); else back()
  })
  el.addEventListener('pointercancel', () => { start = null; back() })
}
export function throwCard(el, dir) {
  el.style.pointerEvents = 'none'; el.inert = true; el.setAttribute('aria-hidden', 'true')
  if (calm() || !el.animate) { el.remove(); return }
  const now = getComputedStyle(el).transform
  const to = { left: 'translate(-130%, 10%) rotate(-22deg)', right: 'translate(130%, 10%) rotate(22deg)', up: 'translate(0, -130%)' }[dir]
  el.animate([{ transform: now === 'none' ? 'none' : now }, { transform: to, opacity: 0 }], { duration: 360, easing: 'cubic-bezier(.3,.5,.4,1)', fill: 'forwards' })
    .finished.then(() => el.remove(), () => el.remove())
}
