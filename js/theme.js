// Runs before the page is drawn, so the chosen design is there from the first moment.
// The list is the only place that knows which designs exist; css/themes.css has their colours.
(() => {
  const KEY = 'deutsch-lernen:look', root = document.documentElement, dark = matchMedia('(prefers-color-scheme: dark)')
  const LOOKS = {
    ortsschild: ['Ortsschild', 'The yellow sign at the edge of every German town', '#ffc914'],
    ubahn: ['U-Bahn', 'Blue enamel and white tiles, like a Berlin station', '#0b4ea2'],
    schwarzwald: ['Schwarzwald', 'Fir green and the red pompoms of the Black Forest hat', '#1f5a43'],
    bauhaus: ['Bauhaus', 'Circle, square, triangle: Weimar, 1923', '#d3202a'],
    nordsee: ['Nordsee', 'A striped beach chair by the North Sea', '#0d6678'],
    lebkuchen: ['Lebkuchenherz', 'Pink sugar icing from the funfair', '#f7a3cb'],
    biergarten: ['Biergarten', 'White and blue diamonds under the chestnut trees', '#1c67ab'],
    fachwerk: ['Fachwerk', 'Dark beams, white walls and geraniums at the window', '#5b3a29'],
    nachtzug: ['Nachtzug', 'Lit windows of a sleeper train to Vienna', '#1e2558'],
    alpen: ['Alpenglühen', 'The last pink light on the mountains', '#9c2c55'],
  }
  const COLOURS = ['--sign', '--sign-ink', '--edge', '--data', '--strike']
  let look = {}
  try { look = JSON.parse(localStorage.getItem(KEY)) || {} } catch { /* first visit, or storage is blocked */ }
  function paint() {
    const night = look.mode === 'dark' || (look.mode !== 'light' && dark.matches)
    root.dataset.theme = Object.hasOwn(LOOKS, look.theme ?? '') ? look.theme : 'ortsschild'
    root.toggleAttribute('data-dark', night)
    root.dataset.font = look.font || ''; root.dataset.size = look.size || 'm'
    root.classList.toggle('less-motion', look.calm === true)
    // An own colour, worked out in js/look.js for light and for dark
    const mine = look.vars?.[night ? 'dark' : 'light'] ?? {}
    for (const c of COLOURS) if (/^#[0-9a-f]{6}$/.test(mine[c])) root.style.setProperty(c, mine[c]); else root.style.removeProperty(c)
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--sky').trim()) // the browser's own bars blend into the page
  }
  dark.addEventListener('change', paint)
  paint()
  globalThis.LOOKS = LOOKS
  globalThis.setLook = patch => {
    const next = { ...look, ...patch }
    if (JSON.stringify(next) === JSON.stringify(look)) return
    look = next
    try { localStorage.setItem(KEY, JSON.stringify(look)) } catch { /* it still counts until the page is closed */ }
    paint()
  }
  globalThis.getLook = () => ({ ...look, theme: root.dataset.theme, mode: ['light', 'dark'].includes(look.mode) ? look.mode : 'auto' })
})()
