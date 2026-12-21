// Small charts out of plain boxes. One colour each, because each shows one thing; numbers are also there as a table.
import { h, date } from './ui.js'

const tip = h('div', { id: 'tip', 'aria-hidden': 'true' })
document.body.append(tip)
const show = e => {
  const el = e.target.closest?.('[data-tip]')
  if (!el) { tip.classList.remove('on'); return }
  const box = el.getBoundingClientRect()
  tip.textContent = el.dataset.tip
  tip.style.left = `${Math.min(Math.max(box.left + box.width / 2, tip.offsetWidth / 2 + 8), innerWidth - tip.offsetWidth / 2 - 8)}px`
  tip.style.top = `${box.top - 8}px`
  tip.classList.add('on')
}
document.addEventListener('pointerover', show); document.addEventListener('pointerdown', show)
addEventListener('scroll', () => tip.classList.remove('on'), { passive: true, capture: true }); addEventListener('hashchange', () => tip.classList.remove('on'))

const short = d => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const points = n => `${n} ${n === 1 ? 'point' : 'points'}`
export const table = (head, rows, label = 'Show as a table') => h('details', { class: 'as-table' }, h('summary', {}, label), h('div', { class: 'table', tabindex: '0', role: 'region', 'aria-label': label }, h('table', {}, h('thead', {}, h('tr', {}, head.map(c => h('th', { scope: 'col' }, c)))), h('tbody', {}, rows.map(r => h('tr', {}, r.map(c => h('td', {}, String(c)))))))))

const nice = n => { const p = 10 ** Math.floor(Math.log10(Math.max(n, 1))); return [1, 2, 5, 10].map(k => k * p).find(k => k >= n) }
export function columns(days, label) {
  const top = nice(Math.max(4, ...days.map(d => d.points))), every = Math.ceil(days.length / 5)
  return h('figure', { class: 'chart' },
    h('div', { class: 'plot', role: 'img', 'aria-label': `${label}. Highest day: ${points(Math.max(...days.map(d => d.points)))}.` },
      h('span', { class: 'grid' }, String(top)), h('span', { class: 'grid half' }, String(top / 2)),
      h('div', { class: 'cols' }, days.map(d => h('span', { class: 'slot', 'data-tip': `${short(d.day)}: ${points(d.points)}` }, d.points > 0 && h('i', { style: `height:${Math.max(1.5, (d.points / top) * 100)}%` }))))),
    h('div', { class: 'axis', 'aria-hidden': 'true' }, days.map((d, i) => h('span', {}, (days.length - 1 - i) % every === 0 ? short(d.day) : ''))),
    table(['Day', 'Points'], days.filter(d => d.points).reverse().map(d => [date(d.day), d.points])))
}
export const spark = days => { const top = Math.max(1, ...days.map(d => d.points)); return h('span', { class: 'spark', role: 'img', 'aria-label': `Last ${days.length} days: ${points(days.reduce((n, d) => n + d.points, 0))}` }, days.map(d => h('i', { class: d.points ? '' : 'none', style: `height:${Math.max(8, (d.points / top) * 100)}%` }))) }

export const bars = rows => h('ul', { class: 'points bars' }, rows.map(r => h('li', { 'data-tip': r.tip }, h('span', {}, r.name), h('div', { class: 'bar' }, h('span', { style: `width:${r.percent}%` })), h('span', {}, r.text))))

export function heat(weeks) {
  const month = w => w.find(Boolean)?.day.toLocaleDateString('en-GB', { month: 'short' })
  const total = weeks.flat().filter(c => c?.points).length
  return h('figure', { class: 'chart' }, h('div', { class: 'heat-wrap', tabindex: '0', role: 'region', 'aria-label': `Practice calendar: ${total} days with practice in ${weeks.length} weeks` },
    h('div', { class: 'heat' }, weeks.map((w, i) => h('div', { class: 'heat-week' }, h('span', { class: 'heat-month' }, i > 0 && month(w) !== month(weeks[i - 1]) ? month(w) : ''), w.map(c => (c ? h('i', { class: `s${c.step}`, 'data-tip': `${short(c.day)}: ${points(c.points)}` }) : h('i', { class: 'off' }))))))),
  h('figcaption', { class: 'muted' }, 'Fewer points ', [0, 1, 2, 3, 4].map(s => h('i', { class: `cell s${s}` })), ' more'),
  table(['Day', 'Points'], weeks.flat().filter(c => c?.points).reverse().map(c => [date(c.day), c.points])))
}

// Parts of a whole, light to dark in their natural order.
export function parts(groups, unit) {
  const total = groups.reduce((n, g) => n + g.n, 0) || 1
  return h('div', { class: 'parts' }, h('div', { class: 'parts-bar', 'aria-hidden': 'true' }, groups.map((g, i) => g.n > 0 && h('i', { class: `p${i}`, style: `flex:${g.n}`, 'data-tip': `${g.name}: ${g.n} ${unit}` }))),
    h('ul', {}, groups.map((g, i) => h('li', {}, h('i', { class: `cell p${i}` }), h('strong', {}, String(g.n)), ` ${g.name} (${Math.round((g.n / total) * 100)} %)`))))
}
