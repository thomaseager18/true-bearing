# True Bearing — setup progress

Personal project. Lives on personal accounts only (GitHub thomaseager18, Supabase and Google on thomaseager18@gmail.com, personal Claude). Nothing here belongs to Skelsee.

- Repo: https://github.com/thomaseager18/true-bearing (public, Pages on from main /)
- App: https://thomaseager18.github.io/true-bearing/ (test: /test/)
- Supabase project ref: wjnnbmcudxwslsymeztk (URL + anon key already filled into index.html and test/index.html)
- Local folder (work PC, temporary): C:\Users\ThomasEagerSkelsee\Projects\true-bearing — git name/email set for this folder only
- Secrets file stays out of the repo (.gitignore blocks *SECRETS*)

## Done
- 10 Dec: Step 1 repo, Step 2 Supabase + sql/01_tables.sql (9 tables, outsider refused), settings filled in, Pages on
- 11 Dec: Step 3 Google Cloud done (Calendar + Tasks APIs, consent screen In production, scopes calendar.events + tasks, OAuth client). Unverified on purpose (100-user limit, "unverified app" screen at sign-in). Privacy page added: privacy.html
- 11 Dec: Step 4A Google sign-in provider + URL configuration done in Supabase

## Decisions
- Claude drafting LEFT OUT for now (11 Dec). No ANTHROPIC_API_KEY / CLAUDE_DAILY_LIMIT secrets. App falls back to its own month split and blank weeks. To turn on later: Anthropic console credit + monthly spend limit, then add ANTHROPIC_API_KEY and CLAUDE_DAILY_LIMIT=20. No app change needed.
- No logo on the Google consent screen (avoids brand verification).

- 11 Dec: Step 4 done. 6 secrets set (no Claude). All 4 functions deployed and probed: 3 refuse without sign-in, push-nudge refuses without the cron secret
- 11 Dec: Step 6 done. cron job true-bearing-reminders active, 2 past every hour

- 11 Dec: Step 7 sign-in hit localhost:3000 (Site URL not saved) then "permission denied for table google_tokens". Cause: 01_tables.sql has no GRANTs and new Supabase projects do not auto-grant. Fix: sql/03_grants.sql

## Next (pick up here)
- Step 7 first run on the Samsung (sign in, setup, add to home screen, test notification, calendar sync), then the tests table in SETUP.md
- Delete TRUE-BEARING-SECRETS.txt from Downloads once it is in the password manager

Not yet proven: that a signed-in user can read/write their own rows (only testable after Google sign-in works, Step 7).
