// The reminder settings on the account page.
import { h, button, toast } from '../ui.js'
import { canRemind, isApple, isInstalled, pushKey, reminderAt, remindMe, stopReminder } from '../remind.js'

export function reminderPanel() {
  const box = h('div', {}), panel = h('div', { class: 'panel form' }, h('h2', {}, 'Daily reminder'), box)
  if (isApple() && !isInstalled()) {
    box.append(h('p', {}, 'Your phone can remind you every day. For that, put this site on your Home Screen first:'),
      h('ol', { class: 'how-to' }, h('li', {}, 'Tap the share button in Safari.'), h('li', {}, 'Choose “Add to Home Screen”.'), h('li', {}, 'Open “Deutsch” from your Home Screen, sign in and come back to this page.')))
    return panel
  }
  if (!canRemind()) { box.append(h('p', {}, 'This browser cannot show reminders. Try it on your phone.')); return panel }
  let key = null
  const hours = Array.from({ length: 16 }, (_, i) => `${String(i + 7).padStart(2, '0')}:00`)
  const draw = at => {
    const status = h('p', { role: 'status' }), time = h('select', {}, hours.map(t => h('option', { value: t, selected: t === (at ?? '19:00') }, t)))
    const on = button(at ? 'Change the time' : 'Remind me every day', async () => {
      on.disabled = true; status.textContent = 'Switching on … Allow notifications if your device asks.'
      const r = await remindMe(time.value, key).catch(e => { console.warn('remind', e?.message); return 'failed' })
      on.disabled = false
      if (r === 'on') { draw(time.value); toast(`You will be reminded at ${time.value}`) }
      else status.textContent = r === 'denied' ? 'Notifications are not allowed. Allow them for this site in your phone or browser settings, then try again.' : 'The reminder could not be switched on. Check the connection and try again.'
    }, at ? 'btn quiet' : 'btn')
    box.replaceChildren(...[h('p', {}, at ? `This device reminds you at ${at}, but only on days when you have not reached your goal yet.` : 'A short message on days when you have not reached your goal yet.'), h('label', {}, 'Time', time),
      h('div', { class: 'row' }, on, at && button('Switch off', async () => { await stopReminder().catch(e => console.warn('remind', e?.message)); draw(null); toast('Reminder switched off') }, 'btn quiet')), status])
  }
  draw(null)
  pushKey().then(k => { key = k }).catch(e => console.warn('remind', e?.message))
  reminderAt().then(at => { if (at) draw(at) }).catch(e => console.warn('remind', e?.message))
  return panel
}
