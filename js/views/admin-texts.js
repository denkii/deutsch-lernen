// Free text messages: set up the iPhone that sends them, and try it out.
import { h, button, date, toast } from '../ui.js'
import { store } from '../store.js'
import { SUPABASE_URL } from '../config.js'
import { textInfo, setRelay, sendText, getPhone, setPhone } from '../admin.js'
import { phoneNumber, textOk, TEXT_MAX, relayKey, hashKey, relayLink } from '../texts.js'
import { admin, head, loaded } from './admin.js'

export const textCode = code => ({
  queued: 'Sent to your iPhone. It sends the message within a minute or two.',
  no_phone: 'There is no mobile number for this yet.',
  not_set_up: 'Text messages are not set up yet. Open Admin, Texts.',
  not_configured: 'Waiting in the queue, but the wake-up email cannot be sent. Run the shortcut “D Learning SMS” on your iPhone by hand.',
  mail_failed: 'Waiting in the queue, but the wake-up email failed. Run the shortcut “D Learning SMS” on your iPhone by hand.',
  not_admin: 'Only an admin can send text messages.',
}[code] ?? 'Not sent. Check the connection and try again.')

const STEPS = [
  'Open the Shortcuts app on your iPhone, tap +, and name the shortcut “D Learning SMS”.',
  'Add the action “Get Contents of URL” and paste your iPhone link into it.',
  'Add “Get Dictionary Value”: get the value for the key “texts” in Contents of URL.',
  'Add “Repeat with Each” and choose the Dictionary Value.',
  'Inside the repeat, add “Get Dictionary Value” for the key “to” in Repeat Item, then another one for the key “text” in Repeat Item.',
  'Still inside, add “Send Message”: the message is the “text” value, the recipient is the “to” value. Open the arrow of the action and turn off “Show When Run”.',
  'Go to Automation, tap +, choose Email. Subject contains “D Learning SMS”. Choose “Run Immediately”, then pick the shortcut “D Learning SMS”.',
  'Send a test below. If the iPhone asks whether Shortcuts may send messages, choose “Always Allow”.',
]

function linkForm(info, reload) {
  const email = h('input', { type: 'email', name: 'email', required: true, maxlength: '200', autocomplete: 'email', value: info.email ?? store.user?.email ?? '' })
  const status = h('p', { role: 'status' }), shown = h('div', {})
  const save = async makeKey => {
    if (!email.checkValidity()) { email.reportValidity(); return }
    if (makeKey && info.ready && !confirm('Make a new iPhone link? The old link stops working, so paste the new one into the shortcut.')) return
    status.textContent = 'Saving …'
    try {
      const key = makeKey ? relayKey() : null
      await setRelay(key && await hashKey(key), email.value.trim())
      status.textContent = makeKey ? '' : 'Address saved.'
      if (!key) return reload()
      const link = h('input', { readonly: true, value: relayLink(SUPABASE_URL, key), 'aria-label': 'Your iPhone link', onfocus: e => e.target.select() })
      shown.replaceChildren(h('div', { class: 'note' }, h('p', {}, h('strong', {}, 'Your iPhone link. '), 'It is shown only now. Keep it to yourself: whoever has it can collect the waiting messages.'), link,
        h('div', { class: 'row' }, button('Copy the link', async () => { try { await navigator.clipboard.writeText(link.value); toast('Link copied') } catch { link.select(); toast('Select the link and copy it') } }, 'btn quiet'))))
    } catch { status.textContent = 'Not saved. Check the connection and try again.' }
  }
  return h('form', { class: 'panel form', onsubmit: e => { e.preventDefault(); save(true) } },
    h('h2', {}, info.ready ? 'Your iPhone link' : '1. Make your iPhone link'),
    h('label', {}, 'Email address for the wake-up email', email),
    h('p', { class: 'muted' }, 'Use an address that is in the Mail app on your iPhone. iCloud Mail arrives at once; Gmail in the Mail app can take up to 15 minutes.'),
    h('div', { class: 'row' }, h('button', { class: 'btn' }, info.ready ? 'Make a new iPhone link' : 'Make the iPhone link'), info.ready && button('Save the address only', () => save(false), 'btn quiet')), status, shown)
}

function testForm(reload) {
  const phone = h('input', { type: 'tel', name: 'phone', required: true, inputmode: 'tel', autocomplete: 'tel', placeholder: '+41 79 123 45 67' })
  const text = h('textarea', { name: 'text', rows: '3', maxlength: String(TEXT_MAX) }); text.value = 'Hallo! This is a test message from D Learning.'
  const status = h('p', { role: 'status' })
  return h('form', { class: 'panel form', onsubmit: async e => {
    e.preventDefault()
    const n = phoneNumber(phone.value)
    if (!n) { status.textContent = 'Write the number with the country code, for example +41 79 123 45 67.'; return }
    if (!textOk(text.value)) { status.textContent = `Write a message of up to ${TEXT_MAX} letters.`; return }
    status.textContent = 'Sending …'
    status.textContent = textCode(await sendText({ phone: n }, text.value.trim()).catch(() => 'offline'))
    setTimeout(reload, 4000)
  } }, h('h2', {}, '3. Send a test'), h('label', {}, 'Mobile number, with the country code', phone), h('label', {}, 'Message', text), h('button', { class: 'btn' }, 'Send the test'), status)
}

export function textsView() {
  return admin('Texts', head('Text messages'), loaded('texts', textInfo, (info, reload) => [
    h('section', { class: 'panel' }, h('p', {}, 'Free text messages, sent by your own iPhone. The site puts them in a queue and emails you; a shortcut on your iPhone then collects and sends them. To iPhones they go as iMessage, which costs nothing; to other phones as SMS from your plan.'),
      h('p', {}, 'Learners with a mobile number get a text with every new task and reminder. Add the number on the learner’s page.'),
      h('p', { class: 'muted' }, info.ready ? `Set up. Waiting now: ${info.waiting}. Last sent: ${info.last_sent ? date(info.last_sent) : 'not yet'}.` : 'Not set up yet. It needs iOS 17 or later, and the iPhone has to be on and online.')),
    linkForm(info, reload),
    h('section', { class: 'panel' }, h('h2', {}, '2. Make the shortcut on your iPhone'), h('ol', { class: 'steps-list' }, STEPS.map(s => h('li', {}, s)))),
    info.ready && testForm(reload)]))
}

// On the learner's page: the number and a message right now
export function phonePanel(l) {
  const box = h('div', {})
  getPhone(l.id).then(saved => {
    const input = h('input', { type: 'tel', name: 'phone', inputmode: 'tel', autocomplete: 'off', placeholder: '+41 79 123 45 67', value: saved })
    const text = h('textarea', { name: 'text', rows: '3', maxlength: String(TEXT_MAX), 'aria-label': `Message to ${l.name}` })
    const status = h('p', { role: 'status' }), send = h('button', { type: 'button', class: 'btn', disabled: !saved }, 'Send text')
    send.onclick = async () => {
      if (!textOk(text.value)) { status.textContent = `Write a message of up to ${TEXT_MAX} letters.`; return }
      send.disabled = true; status.textContent = 'Sending …'
      const code = await sendText({ user: l.id }, text.value.trim()).catch(() => 'offline')
      send.disabled = false; status.textContent = textCode(code); if (code === 'queued') text.value = ''
    }
    box.replaceChildren(h('form', { class: 'panel form', onsubmit: async e => {
      e.preventDefault()
      const n = input.value.trim() ? phoneNumber(input.value) : ''
      if (n === null) { status.textContent = 'Write the number with the country code, for example +41 79 123 45 67.'; return }
      try { await setPhone(l.id, n); input.value = n; send.disabled = !n; toast(n ? 'Number saved' : 'Number removed') } catch { status.textContent = 'Not saved. Check the connection and try again.' }
    } }, h('h2', {}, 'Text messages'), h('p', { class: 'muted' }, h('span', {}, 'Free, sent by your iPhone. '), h('a', { href: '#/admin/texts' }, 'Set up text messages')),
      h('label', {}, 'Mobile number, with the country code', input), h('button', { class: 'btn quiet' }, 'Save number'),
      h('label', {}, `Message to ${l.name}`, text), send, status))
  }).catch(() => box.replaceChildren(h('p', { class: 'panel' }, 'The mobile number could not be loaded.')))
  return box
}
