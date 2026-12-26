// How the app moves: cards that settle, the drop behind a chosen tab, celebrations, numbers that count up.
// Everything visual stays still for people who asked for less motion, on their device or on the page "Make it yours".
// GSAP and Lenis lie in vendor/. Should one of them be missing, the end result is there at once.
import { cue, tap } from './feel.js'

export const calm = () => (globalThis.document?.documentElement?.classList.contains('less-motion') || (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true))

// Scrolling with a mouse wheel glides. Fingers, sheets, tables and text fields keep the scrolling they always had.
let lenis = null
export function moves() {
  if (calm() || !globalThis.Lenis || !matchMedia('(pointer: fine)').matches) { lenis?.destroy(); lenis = null } else lenis ??= new globalThis.Lenis({ autoRaf: true, lerp: .14, prevent: n => Boolean(n.closest?.('dialog, textarea, select, .table, .as-table, .heat-wrap, .call-live')) })
}
export const toTop = () => (lenis ? lenis.scrollTo(0, { immediate: true, force: true }) : scrollTo({ top: 0, behavior: 'instant' }))

// Pages to look at settle in when they open. Pages to practise on are simply there.
export const settles = path => !/^\/(lesson|test|exam|call|game|cards|today|speak|task|placement|own|list|admin|search)(\/|$)/.test(path)
// True while a page opens, false when it is only drawn again because something changed.
export const page = { opening: true }

const STILL = 'h1, h2, p, header, .back'
function parts(el, deep = 0) {
  return [...el.children].flatMap(c => {
    const box = c.getBoundingClientRect()
    if (!box.height || box.top > innerHeight || c.matches(STILL)) return []
    return box.height < innerHeight * 1.5 ? [c] : deep < 2 ? parts(c, deep + 1) : [] // a very long list is not moved as one piece
  })
}
// Cards come out of the depth once, close together. They can be tapped from the first moment.
// "shared" is a card the browser is already moving over from the page before.
export function settle(el, { shared = false } = {}) {
  const gsap = globalThis.gsap
  if (!gsap || calm() || document.hidden) return false
  const cards = parts(el).filter(c => !shared || !c.style.viewTransitionName).slice(0, 9)
  if (!cards.length) return false
  const run = gsap.fromTo(cards, { y: 18, scale: .975, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: .55, stagger: .035, ease: 'expo.out', clearProps: 'transform,opacity', onUpdate: () => { if (!cards[0].isConnected) run.kill() } })
  return true
}

// The mark behind a chosen tab moves like a drop: it stretches on the way and lands softly.
export function glide(lens, to, jump) {
  if (!lens || !to) return
  const gsap = globalThis.gsap, x = to.offsetLeft, w = to.offsetWidth
  if (!gsap) { lens.style.transform = `translateX(${x}px)`; lens.style.width = `${w}px`; return }
  gsap.killTweensOf(lens) // a glide that still runs would pull it back to the old place
  if (calm() || jump) { gsap.set(lens, { x, width: w, scaleX: 1, scaleY: 1 }); return }
  gsap.to(lens, { x, width: w, duration: .6, ease: 'back.out(1.4)' })
  gsap.fromTo(lens, { scaleX: 1.22, scaleY: .84 }, { scaleX: 1, scaleY: 1, duration: .8, ease: 'elastic.out(1, .55)' })
}
// Puts such a drop into a bar of tabs. With a key the next page goes on from where the drop was on the page before.
const places = {}
const CHOSEN = '[aria-current], [aria-selected=true], [aria-pressed=true]'
export function dropBar(bar, key) {
  const lens = document.createElement('i')
  lens.className = 'lens'; lens.setAttribute('aria-hidden', 'true')
  let placed = false
  const place = jump => {
    const to = bar.querySelector(CHOSEN)
    if (lens.parentNode !== bar) bar.prepend(lens)
    if (!to?.offsetWidth) return
    const from = !placed && key && places[key]
    if (from && !jump) glide(lens, from, true)
    glide(lens, to, jump || (!placed && !from))
    if (bar.scrollWidth > bar.clientWidth + 1) bar.scrollTo({ left: to.offsetLeft - (bar.clientWidth - to.offsetWidth) / 2, behavior: placed && !calm() ? 'smooth' : 'instant' })
    placed = true
    if (key) places[key] = { offsetLeft: to.offsetLeft, offsetWidth: to.offsetWidth }
  }
  new ResizeObserver(() => place(placed)).observe(bar)
  return () => { if (bar.isConnected && placed) place(false) }
}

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
