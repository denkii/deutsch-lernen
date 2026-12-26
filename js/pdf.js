// The test result as a PDF, made on the device.
import { isMk, toLatin } from './script.js'
let loading
function loadJsPdf() {
  return (loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'vendor/jspdf.js'; s.onload = () => resolve(globalThis.jspdf.jsPDF)
    s.onerror = () => { loading = null; reject(new Error('PDF module did not load')) }
    document.head.append(s)
  }))
}
// The built-in PDF fonts know German letters and quotes, but not arrows.
// They have no Cyrillic either, so Macedonian is written in Latin letters: žena as zhena.
const inLatin = t => (isMk(t) ? toLatin(t).replace(/[žčš]/g, c => ({ ž: 'zh', č: 'ch', š: 'sh' })[c]).replace(/[ŽČŠ]/g, c => ({ Ž: 'Zh', Č: 'Ch', Š: 'Sh' })[c]) : String(t))
export const plain = t => inLatin(t).replace(/→/g, '->').replace(/ˈ/g, "'").replace(/[^\x20-\x7e\u00a0-\u00ff\n€„“”‘’–—…•]/g, '?')

export async function resultPdf(r, name) {
  const JsPdf = await loadJsPdf()
  const doc = new JsPdf({ unit: 'mm', format: 'a4' })
  const mk = String(r.ref).startsWith('mk-')
  const L = 20, W = 170, BOTTOM = 280
  let y = 20
  const text = (t, { size = 11, bold = false, color = [20, 32, 43], gap = 2, x = L } = {}) => {
    doc.setFontSize(size).setFont('helvetica', bold ? 'bold' : 'normal')
    const line = size * 0.46
    for (const l of doc.splitTextToSize(plain(t), W - (x - L))) {
      if (y + line > BOTTOM) { doc.addPage(); y = 20; doc.setFontSize(size).setFont('helvetica', bold ? 'bold' : 'normal') }
      doc.setTextColor(...color).text(l, x, y + line * 0.8); y += line
    }
    y += gap
  }
  const space = need => { if (y + need > BOTTOM) { doc.addPage(); y = 20 } }

  doc.setFillColor(255, 201, 20).setDrawColor(20, 32, 43).setLineWidth(1).roundedRect(L, y, W, 34, 3, 3, 'FD')
  doc.setTextColor(20, 32, 43).setFont('helvetica', 'bold').setFontSize(22).text(plain(r.title), L + W / 2, y + 15, { align: 'center', maxWidth: W - 12 })
  doc.setFont('helvetica', 'normal').setFontSize(12).text(plain(`${name ? name + ', ' : ''}${new Date(r.t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`), L + W / 2, y + 27, { align: 'center' })
  y += 44
  text(`${r.score} % – ${r.passed ? mk ? 'Passed!' : 'Bestanden! (passed)' : 'Not passed yet (60 % needed)'}`, { size: 18, bold: true, gap: 1 })
  text(`${r.points} of ${r.max} points`, { gap: mk ? 2 : 6 })
  if (mk) text('Macedonian words are written in Latin letters here: zh = ж, ch = ч, sh = ш.', { size: 10, color: [80, 95, 107], gap: 5 })
  for (const s of r.sections) {
    space(9)
    doc.setFontSize(11).setFont('helvetica', 'normal').setTextColor(20, 32, 43).text(s.name, L, y + 4)
    doc.setFillColor(225, 232, 237).rect(L + 45, y, 95, 5, 'F')
    if (s.points) doc.setFillColor(20, 32, 43).rect(L + 45, y, 95 * (s.points / s.max), 5, 'F')
    doc.text(`${s.points} / ${s.max}`, L + 146, y + 4); y += 9
  }
  y += 5
  text(r.wrong.length ? 'To practise again' : mk ? 'No mistakes. Perfect!' : 'No mistakes. Perfekt!', { size: 14, bold: true, gap: 3 })
  for (const w of r.wrong) {
    space(20)
    text(`${w.section}: ${w.q}`, { bold: true, gap: 0.5 })
    text(`Your answer: ${w.given}`, { gap: 0.5 })
    text(`Right answer: ${w.right}`, { gap: 0.5 })
    if (w.why) text(w.why, { size: 10, color: [80, 95, 107], gap: 0 })
    y += 4
  }
  if (r.writing) {
    space(30); y += 3
    text(r.kind === 'exam' ? 'Writing' : 'Writing (not scored)', { size: 14, bold: true, gap: 2 })
    text(r.writing.task, { size: 10, color: [80, 95, 107] }); text(r.writing.text, { gap: 4 })
    text('Example answer', { bold: true, gap: 1 }); text(r.writing.model)
  }
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) doc.setPage(i).setFontSize(9).setTextColor(80, 95, 107).text(`D Learning – page ${i} of ${pages}. Practice test, not an official certificate.`, L, 290)
  return doc
}
export const fileName = r => `${String(r.ref).startsWith('mk-') ? 'Result' : 'Ergebnis'}-${inLatin(r.title).replace(/[^\wäöüÄÖÜß]+/g, '-')}-${new Date(r.t).toISOString().slice(0, 10)}.pdf`
