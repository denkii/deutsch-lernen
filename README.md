# Deutsch lernen

A website for learning German from A1 to C2, and Macedonian at A1: words with a spaced-repetition trainer, grammar, exercises, reading, listening, writing, speaking and tests with a PDF result.

The German course follows the CEFR levels and the four exam parts that the Goethe-Institut uses. All texts and exercises are written for this project. It is not an official Goethe-Institut product.

## Run it

No build step. `npm start` serves the site on http://localhost:4321, `npm test` checks the logic and all course content.

- `data/` course content, one file per level
- `js/` the app; progress is kept on the device and, when signed in, merged into one database row per learner
- `supabase/` the tables and the function that emails a result

## Two courses

German and Macedonian share the pages, the word trainer, the points and the progress. The switch is on the first page and in the settings.

- `data/mk-a1.js` is the Macedonian course. Its ids start with `mk-`. A noun is written `книга (f), книги | book | Читам книга.`
- `data/index.js` keeps the open course in `course` and `levels`; `useCourse()` changes it. `allLevels` has both.
- `js/lang.js` holds praise and fixed phrases in both languages, `js/script.js` tells the languages apart by their letters and writes Cyrillic in Latin letters. Answers count in both.

## Sound

Every sentence of both courses has a recording in `voice/`, made with computer voices. `js/voicekey.js` splits a text into sentences and gives each one its file name; `data/voice.js` lists the recordings that exist. A changed or new sentence without a recording is read by the voice of the device, or stays silent in Macedonian where there is none. `tests/recordings.test.js` tells which ones are missing.

## Accounts and email

Accounts are created in the Supabase dashboard (Authentication, Users, Add user).

An admin account gets the admin area (Account, Open the admin area): an overview of everybody, one detailed page per learner (lessons, words, tests, practice calendar, private notes), tasks with correction, reminders and filters, word lists, weekly goals, and spreadsheets. Never sent to it: notes, texts that were not handed in for a task, single answers, and chats with the tutor. To make an account an admin, add its user id to the table `private.admins` in the SQL editor; delete the row to take the right away.

Two Edge Functions send email: `notify-task` tells a learner about a new task (admins only), `send-result` sends a test result as PDF to the signed-in learner. Both stay silent until these secrets are set under Edge Functions, Secrets:

- `BREVO_API_KEY` and `MAIL_FROM`: a key from Brevo and the sender address confirmed there. Works without a domain.
- or `RESEND_API_KEY` and `RESULT_FROM`: Resend needs a verified domain to write to anyone but its own account holder.

## Designs

Ten designs, each light and dark. `js/theme.js` lists them and sets the choice before the page is drawn; `css/themes.css` has one block of colours and shapes per design. `css/glass.css` lies on top of all of them: floating bars and panels in the style of iOS 26, solid for people who asked their device for more contrast or less transparency.

Under Account, Make it yours, every learner shapes the app: design, main colour, headings, text size, the cards of the start page and how it feels. `js/look.js` knows what can be chosen and keeps every colour readable; the choice is saved with the progress, with its own time, so it follows the learner to every device.

`js/motion.js` holds all movement. Cards settle once when a page opens, never while practising. With "less motion" on the device or in the app everything stands still. GSAP and Lenis are copied into `vendor/` by `scripts/vendor.js`; without them the app works the same, only calmer.

## Daily plan, speaking and exams

`js/plan.js` puts together ten minutes a day from due words, mistakes and sentences of finished lessons. `js/badges.js` works out the badges from the saved progress. `data/exam-a1.js` holds two complete A1 practice exams; `js/exam.js` counts the points.

For speaking practice the browser records a sentence and the Edge Function `hear` has it turned into text by the same AI service as the tutor (150 recordings a day for each learner, the recordings are not stored). Without an account or a key learners can still record and listen to themselves.

## Recordings, own lessons, duels and reminders

An admin can ask for a recording as a task, write own lessons (text, words, questions), read texts and words aloud, and let two people compare their points of the week. What learners hand in lies in the private storage bucket `recordings` (only they and admins can listen), what an admin records lies in `voices`.

Every ten minutes the database looks whether something is due (`supabase/migrations/20261222010000_clock.sql`) and only then calls the Edge Function `clockwork`. It emails admins about news and sends a report on Sunday evening (each admin can switch both off under Emails), and it sends the daily reminder to devices that asked for one. On an iPhone reminders only work when the site was added to the Home Screen. The key pair for them is made on the first run and stays in the vault of the database.

## AI tutor

The Edge Function `tutor` passes a chat on to an AI service and streams the answer back. Only signed-in learners can use it, 60 questions a day each; the database counts them, and nothing they write is stored. It stays silent until this secret is set:

- `AI_KEY`: a free key from console.groq.com

Optional: `AI_HEAR_URL` and `AI_HEAR_MODEL` for speech, `AI_URL` and `AI_MODELS` (names with commas, the next one is used when the first is busy) for any other service with the OpenAI chat format.
