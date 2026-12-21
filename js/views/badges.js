// The badges on the progress page, and a short message when a new one is earned.
import { h, de, icon, bar, toast } from '../ui.js'
import { store } from '../store.js'
import { badges } from '../badges.js'
import { celebrate } from '../motion.js'

export function badgeList(state) {
  const all = badges(state), mine = all.filter(b => b.done), open = all.filter(b => !b.done).sort((a, b) => b.n / b.max - a.n / a.max)
  const item = b => h('li', { class: b.done ? 'badge won' : 'badge' }, h('span', { class: 'medal' }, icon('star')), h('span', {}, de(b.name, 'strong'), h('span', { class: 'muted' }, b.text), !b.done && b.max > 1 && [bar(b.n, b.max, b.name), h('span', { class: 'muted fine' }, `${b.n} of ${b.max}`)], b.done && h('span', { class: 'sr' }, ' (earned)')))
  return h('div', {}, h('p', {}, mine.length ? `${mine.length} of ${all.length} earned.` : 'You earn badges by learning. The first one comes quickly.'),
    h('ul', { class: 'badges' }, mine.map(item), open.slice(0, 4).map(item)),
    open.length > 4 && h('details', {}, h('summary', {}, 'All other badges'), h('ul', { class: 'badges' }, open.slice(4).map(item))))
}

const key = () => `deutsch-lernen:badges:${store.user?.id ?? 'guest'}`
let timer
export function watchBadges() {
  clearTimeout(timer)
  timer = setTimeout(() => {
    const now = badges(store.state).filter(b => b.done)
    let known = null
    try { known = JSON.parse(localStorage.getItem(key())) } catch { /* nothing kept yet */ }
    const fresh = now.filter(b => !known?.includes(b.id))
    if (!fresh.length && known) return
    try { localStorage.setItem(key(), JSON.stringify([...new Set([...(known ?? []), ...now.map(b => b.id)])])) } catch { return }
    // Many at once means they came from another device, not from something done just now.
    if (known && fresh.length <= 2) { toast(`New badge: ${fresh.map(b => b.name).join(' and ')}`); celebrate() }
  }, 900)
}
