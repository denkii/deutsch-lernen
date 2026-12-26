// What the letters tell us: Macedonian is written in Cyrillic, everything else here is German. No page, no server.
export const isMk = text => /[\u0400-\u04FF]/.test(String(text ?? ''))
export const langOf = text => (isMk(text) ? 'mk' : 'de')

const LATIN = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', ѓ: 'gj', е: 'e', ѐ: 'e', ж: 'ž', з: 'z', ѕ: 'dz', и: 'i', ѝ: 'i', ј: 'j', к: 'k', л: 'l', љ: 'lj', м: 'm', н: 'n', њ: 'nj', о: 'o', п: 'p', р: 'r', с: 's', т: 't', ќ: 'kj', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'č', џ: 'dž', ш: 'š' }
// "Ѓорѓи" → "Gjorgji"
export const toLatin = text => String(text ?? '').replace(/[\u0400-\u04FF]/g, c => {
  const low = c.toLowerCase(), out = LATIN[low]
  return out === undefined ? '' : c === low ? out : out[0].toUpperCase() + out.slice(1)
})
// One plain spelling for Cyrillic, "ž" and "zh", so an English keyboard is enough to answer. Expects lower case.
const PLAIN = { ž: 'zh', č: 'ch', š: 'sh', ǵ: 'gj', ḱ: 'kj' }
export const foldMk = text => toLatin(text).replace(/[žčšǵḱ]/g, c => PLAIN[c]).replace(/ts/g, 'c').replace(/y/g, 'j')

// Macedonian puts "the" on the end of the word: книга → книгата, маж → мажот
export function withThe({ word, article }) {
  if (/а$/.test(word)) return `${word}та`
  if (/[оеиу]$/.test(word)) return `${word}то`
  return article === 'една' ? (/ст$/.test(word) ? `${word}а` : `${word}та`) : `${word}от`
}
export const pluralWithThe = plural => (plural === 'луѓе' ? 'луѓето' : /а$/.test(plural) ? `${plural}та` : `${plural}те`)
