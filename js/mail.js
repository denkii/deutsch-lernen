import { client, store } from './store.js'
import { resultPdf, fileName } from './pdf.js'

// "sent", or the reason why not: signed_out, not_configured, mail_failed, offline
export async function emailResult(record) {
  if (!store.user) return 'signed_out'
  const doc = await resultPdf(record, store.state.profile.name)
  const pdf = doc.output('datauristring').split('base64,')[1]
  const { data, error } = await client.functions.invoke('send-result', { body: { pdf, title: record.title, score: record.score } })
  if (!error) return data.code
  const body = await error.context?.json?.().catch(() => null)
  return body?.code ?? 'offline'
}
export async function pdfFile(record) {
  const doc = await resultPdf(record, store.state.profile.name)
  return new File([doc.output('blob')], fileName(record), { type: 'application/pdf' })
}
export function download(file) {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url; a.download = file.name; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
export const canShare = file => !!navigator.canShare?.({ files: [file] })
