// Reads the colours of the ten designs, light and dark, out of css/themes.css, so tests measure what people see.
import { readFileSync } from 'node:fs'

const full = v => (/^#[0-9a-f]{3}$/i.test(v) ? '#' + [...v.slice(1)].map(c => c + c).join('') : v)
export function blocks(file) {
  const css = readFileSync(new URL(file, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), out = {}
  for (const [, sel, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const vars = Object.fromEntries([...body.matchAll(/--([\w-]+):\s*([^;]+)/g)].map(m => [m[1], full(m[2].trim())]))
    if (Object.keys(vars).length) out[sel.trim()] = { ...out[sel.trim()], ...vars }
  }
  return out
}
export function designs() {
  const b = blocks('../css/themes.css'), base = b[':root, [data-theme=ortsschild]'], list = []
  const names = ['ortsschild', ...Object.keys(b).map(s => s.match(/^\[data-theme=(\w+)\]$/)?.[1]).filter(Boolean)]
  for (const name of names) {
    const own = b[`[data-theme=${name}]`] ?? {}
    list.push({ name, mode: 'light', ...base, ...own }, { name, mode: 'dark', ...base, ...b['[data-dark]'], ...own, ...b[`[data-theme=${name}][data-dark]`] })
  }
  return list
}
