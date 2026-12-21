# Deutsch lernen

A website for learning German from A1 to C2: words with a spaced-repetition trainer, grammar, exercises, reading, listening, writing, speaking and tests with a PDF result.

It follows the CEFR levels and the four exam parts that the Goethe-Institut uses. All texts and exercises are written for this project. It is not an official Goethe-Institut product.

## Run it

No build step. `npm start` serves the site on http://localhost:4321, `npm test` checks the logic and all course content.

- `data/` course content, one file per level
- `js/` the app; progress is kept on the device and, when signed in, merged into one database row per learner
- `supabase/` the tables and the function that emails a result

## Accounts and email

Accounts are created in the Supabase dashboard (Authentication, Users, Add user). To switch on email, store a Resend key as the Edge Function secret `RESEND_API_KEY`. With your own domain verified at Resend, also set `RESULT_FROM`. The function only ever writes to the signed-in learner's own address.

An admin account gets a read-only page with everybody's progress, points and test results (Account, All learners). Notes, written texts and single answers are never sent to it. To make an account an admin, add its user id to the table `private.admins` in the SQL editor; delete the row to take the right away.
