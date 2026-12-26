// Copies the pinned browser builds and fonts out of node_modules, so the site needs no build step.
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
const files = {
  '@supabase/supabase-js/dist/umd/supabase.js': 'vendor/supabase.js',
  'jspdf/dist/jspdf.umd.min.js': 'vendor/jspdf.js',
  '@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-600-normal.woff2': 'fonts/barlow-600.woff2',
  '@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-700-normal.woff2': 'fonts/barlow-700.woff2',
  '@fontsource-variable/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2': 'fonts/atkinson.woff2',
  '@fontsource-variable/jost/files/jost-latin-wght-normal.woff2': 'fonts/jost.woff2',
  '@fontsource-variable/jost/files/jost-cyrillic-wght-normal.woff2': 'fonts/jost-cyrillic.woff2',
  '@fontsource-variable/fredoka/files/fredoka-latin-wght-normal.woff2': 'fonts/fredoka.woff2',
  '@fontsource/zilla-slab/files/zilla-slab-latin-700-normal.woff2': 'fonts/zilla-700.woff2',
}
for (const [from, to] of Object.entries(files)) copyFileSync(`node_modules/${from}`, to)
// Movement. The last line points to a source map that is not published, so it goes.
for (const lib of ['gsap', 'lenis']) writeFileSync(`vendor/${lib}.js`, readFileSync(`node_modules/${lib}/dist/${lib}.min.js`, 'utf8').replace(/\n?\/\/# sourceMappingURL=.*\s*$/, '\n'))
