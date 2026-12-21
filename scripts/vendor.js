// Copies the pinned browser builds and fonts out of node_modules, so the site needs no build step.
import { copyFileSync } from 'node:fs'
const files = {
  '@supabase/supabase-js/dist/umd/supabase.js': 'vendor/supabase.js',
  'jspdf/dist/jspdf.umd.min.js': 'vendor/jspdf.js',
  '@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-600-normal.woff2': 'fonts/barlow-600.woff2',
  '@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-700-normal.woff2': 'fonts/barlow-700.woff2',
  '@fontsource-variable/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2': 'fonts/atkinson.woff2',
}
for (const [from, to] of Object.entries(files)) copyFileSync(`node_modules/${from}`, to)
