// What the emails and reminders say.
import { escape } from '../_shared/mail.ts'
import type { Device, Vapid } from '../_shared/push.ts'

export const SITE = 'https://denkii.github.io/deutsch-lernen/'
type News = { id: number; who: string; kind: 'handed' | 'done' | 'passed'; ref: string; title: string; score: number | null }
type Week = { who: string; points: number; before: number; days: number; words: number; tests: { title: string; score: number; passed: boolean }[]; done: number; open: number; waiting: number }
export type Reminder = Device & { name: string | null; points: number; goal: number }
export type Jobs = { news: News[]; push: Reminder[]; week: Week[] | null; admins: { email: string; news: boolean; weekly: boolean }[]; vapid: Vapid | null }

const frame = (inner: string, link: string, label: string) => `<div style="font:16px/1.5 sans-serif;color:#14202b;max-width:36rem">${inner}
<p><a href="${SITE}${link}" style="display:inline-block;background:#ffc914;color:#14202b;font-weight:bold;padding:12px 22px;border-radius:8px;text-decoration:none">${label}</a></p>
<p style="color:#55636f;font-size:13px">Welche Mails du bekommst, stellst du im Admin-Bereich unter „Emails“ ein.</p></div>`
const what = (n: News) => {
  const who = `<strong>${escape(n.who)}</strong>`, title = `„${escape(n.title)}“`, score = n.score === null ? '' : ` (${n.score} %)`
  return n.kind === 'handed' ? `${who} hat ${title} abgegeben. Das wartet auf deine Korrektur.` : n.kind === 'done' ? `${who} hat die Aufgabe ${title} erledigt${score}.` : `${who} hat einen Test bestanden: ${title}${score}.`
}
export const newsMail = (news: News[]) => {
  const handed = news.filter((n) => n.kind === 'handed'), one = news.length === 1
  const subject = !one ? `${news.length} Neuigkeiten vom Deutschlernen` : news[0].kind === 'handed' ? `${news[0].who} hat etwas abgegeben` : news[0].kind === 'done' ? `${news[0].who} hat eine Aufgabe erledigt` : `${news[0].who} hat einen Test bestanden`
  const [link, label] = handed.length === 1 ? [`#/admin/task/${handed[0].ref}`, 'Ansehen und korrigieren'] : handed.length ? ['#/admin/tasks/waiting', 'Alles zum Korrigieren'] : ['#/admin', 'Admin-Bereich öffnen']
  return { subject, html: frame(news.map((n) => `<p>${what(n)}</p>`).join(''), link, label) }
}
export const weekMail = (week: Week[]) => ({
  subject: 'Wochenbericht: Deutsch lernen',
  html: frame(week.length ? week.map((w) => {
    const diff = w.points - w.before, n = (x: number, one: string, many: string) => `${x} ${x === 1 ? one : many}`
    return `<h2 style="font-size:19px;margin:22px 0 4px">${escape(w.who)}</h2><ul style="margin:0;padding-left:20px">
<li>${n(w.points, 'Punkt', 'Punkte')} diese Woche${w.before || w.points ? `, ${diff === 0 ? 'genauso viele wie' : `${Math.abs(diff)} ${diff > 0 ? 'mehr' : 'weniger'} als`} letzte Woche` : ''}</li>
<li>An ${n(w.days, 'Tag', 'Tagen')} gelernt, ${n(w.words, 'Wort', 'Wörter')} gesammelt</li>
${w.tests.map((t) => `<li>Test „${escape(t.title ?? '')}“: ${Number(t.score)} %, ${t.passed ? 'bestanden' : 'nicht bestanden'}</li>`).join('')}
<li>${n(w.done, 'Aufgabe', 'Aufgaben')} erledigt, ${w.open} offen${w.waiting ? `, ${w.waiting} zum Korrigieren` : ''}</li></ul>`
  }).join('') : '<p>Noch lernt niemand mit.</p>', '#/admin', 'Alles ansehen'),
})
export const reminder = (r: Reminder) => ({
  title: r.name ? `Hallo ${r.name}!` : 'Hallo!',
  body: r.points ? `Heute noch ${r.goal - r.points} ${r.goal - r.points === 1 ? 'Punkt' : 'Punkte'} bis zum Ziel. You are almost there.` : 'Heute noch 5 Minuten Deutsch? Your ten minutes for today are ready.',
  url: '#/today',
})
