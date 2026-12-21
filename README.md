# Deutsch lernen

A website for learning German from A1 to C2: words with a spaced-repetition trainer, grammar, exercises, reading, listening, writing, speaking and tests with a PDF result.

It follows the CEFR levels and the four exam parts that the Goethe-Institut uses. All texts and exercises are written for this project. It is not an official Goethe-Institut product.

## Run it

No build step. `npm start` serves the site on http://localhost:4321, `npm test` checks the logic and all course content.

- `data/` course content, one file per level
- `js/` the app; progress is kept on the device and, when signed in, merged into one database row per learner
- `supabase/` the tables and the function that emails a result

## Accounts and email

Accounts are created in the Supabase dashboard (Authentication, Users, Add user).

An admin account gets the admin area (Account, Open the admin area): give tasks to one person or everyone, correct texts, make word lists, set weekly goals and see progress, points and test results. Notes, texts that were not handed in for a task, and single answers are never sent to it. To make an account an admin, add its user id to the table `private.admins` in the SQL editor; delete the row to take the right away.

Two Edge Functions send email: `notify-task` tells a learner about a new task (admins only), `send-result` sends a test result as PDF to the signed-in learner. Both stay silent until these secrets are set under Edge Functions, Secrets:

- `BREVO_API_KEY` and `MAIL_FROM`: a key from Brevo and the sender address confirmed there. Works without a domain.
- or `RESEND_API_KEY` and `RESULT_FROM`: Resend needs a verified domain to write to anyone but its own account holder.
